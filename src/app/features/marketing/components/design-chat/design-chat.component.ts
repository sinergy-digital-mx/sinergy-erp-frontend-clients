import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArrowUp, ImagePlus, LucideAngularModule, Mic, Sparkles, Square, X } from 'lucide-angular';
import { Subscription, firstValueFrom } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { AI_SETTINGS_ROUTE, MAX_CHAT_IMAGES } from '../../config/bulk-email.config';
import type { CampaignDesign, DesignAnswer, UploadedImage } from '../../models/bulk-email.model';
import { BulkEmailService } from '../../services/bulk-email.service';
import { prepareImage } from '../../utils/image-file.util';

export interface DesignDraft {
  name: string;
  subject: string;
  preheader: string;
  design: CampaignDesign | null;
  images: string[];
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  images: string[];
  failed?: boolean;
  changed?: boolean;
}

/** Ideas para empezar; quedan en la caja para completarlas. */
const STARTERS = [
  { title: 'Promoción', text: 'Quiero anunciar una promoción de ' },
  { title: 'Invitación', text: 'Quiero invitar a un evento. Es ' },
  { title: 'Novedades', text: 'Quiero contar las novedades del mes: ' },
  { title: 'Aviso', text: 'Quiero avisar que ' },
];
const TWEAKS = ['Hazlo más corto', 'Prueba con otros colores', 'Haz la portada más llamativa', 'Dale un tono más cercano'];

/** Conversación con la IA que diseña el correo. El resultado sale por `answered`; aquí no se guarda nada. */
@Component({
  selector: 'app-design-chat',
  imports: [LucideAngularModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './design-chat.component.html',
  styleUrl: './design-chat.component.scss',
})
export class DesignChatComponent {
  private readonly api = inject(BulkEmailService);
  private readonly toast = inject(ToastService);

  readonly draft = input.required<DesignDraft>();
  /** null = todavía no se sabe. */
  readonly available = input<boolean | null>(null);
  /** Parte del correo que se tocó: el siguiente mensaje habla de ella. */
  readonly target = input<{ index: number; label: string } | null>(null);
  /** Mensaje escrito en la lista de campañas: se manda al abrir. */
  readonly first = input('');

  readonly answered = output<DesignAnswer>();
  readonly working = output<boolean>();
  readonly uploaded = output<UploadedImage>();
  readonly targetCleared = output<void>();
  /** Celular: ver el correo. */
  readonly show = output<void>();

  readonly icons = { ArrowUp, ImagePlus, Mic, Sparkles, Square, X };
  readonly starters = STARTERS;
  readonly tweaks = TWEAKS;
  readonly settingsRoute = AI_SETTINGS_ROUTE;
  readonly messages = signal<ChatMessage[]>([]);
  readonly text = signal('');
  readonly images = signal<UploadedImage[]>([]);
  readonly sending = signal(false);
  readonly uploading = signal(false);
  readonly recording = signal(false);
  readonly canDictate = !!speech();
  readonly canSend = computed(() => !this.sending() && !this.uploading() && (!!this.text().trim() || !!this.images().length));

  private readonly box = viewChild<ElementRef<HTMLTextAreaElement>>('box');
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private request?: Subscription;
  private recognition: any = null;
  private started = false;

  constructor() {
    effect(() => {
      const first = this.first();
      if (!first || !this.available() || this.started) return;
      this.started = true;
      untracked(() => {
        this.text.set(first);
        this.send();
      });
    });
    effect(() => {
      this.messages();
      this.sending();
      const element = this.scroller()?.nativeElement;
      if (element) setTimeout(() => element.scrollTo({ top: element.scrollHeight }));
    });
    // La caja crece con lo escrito, hasta el tope del estilo.
    effect(() => {
      this.text();
      const element = this.box()?.nativeElement;
      if (!element) return;
      setTimeout(() => {
        element.style.height = 'auto';
        element.style.height = `${element.scrollHeight}px`;
      });
    });
    // Tocar una parte del correo lleva a escribir qué se le cambia. En celular no: abriría el teclado.
    effect(() => {
      if (this.target() && window.innerWidth >= 1100) this.box()?.nativeElement.focus();
    });
    inject(DestroyRef).onDestroy(() => {
      this.request?.unsubscribe();
      this.stopDictation();
    });
  }

  start(text: string): void {
    this.text.set(text);
    const element = this.box()?.nativeElement;
    setTimeout(() => {
      element?.focus();
      element?.setSelectionRange(text.length, text.length);
    });
  }

  ask(text: string): void {
    if (this.sending()) return;
    this.text.set(text);
    this.send();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    this.send();
  }

  send(): void {
    if (!this.canSend()) return;
    this.stopDictation();
    const typed = this.text().trim();
    const target = this.target();
    const attached = this.images();
    const { images, ...draft } = this.draft();
    const history = this.messages()
      .filter((message) => !message.failed)
      .slice(-16)
      .map(({ role, text }) => ({ role, text: text || 'Adjunté una imagen.' }));
    const message = target ? `(Sobre el bloque ${target.index + 1}, ${target.label})\n${typed}` : typed;

    this.messages.update((list) => [...list, { role: 'user', text: typed, images: attached.map((image) => image.url) }]);
    this.text.set('');
    this.images.set([]);
    this.setSending(true);
    this.request = this.api.design({ ...draft, message, history, images: images.slice(-40), attached: attached.map((image) => image.id) }).subscribe({
      next: (answer) => {
        this.setSending(false);
        this.messages.update((list) => [...list, { role: 'assistant', text: answer.reply, images: [], changed: !!answer.design }]);
        this.targetCleared.emit();
        this.answered.emit(answer);
      },
      error: (error) => {
        this.setSending(false);
        this.fail(resolveHttpErrorMessage(error, 'La IA no contestó. Intenta otra vez.'), typed, attached);
      },
    });
  }

  stop(): void {
    this.request?.unsubscribe();
    this.setSending(false);
    const last = this.messages().at(-1);
    this.messages.update((list) => list.slice(0, -1));
    if (last && !this.text()) this.text.set(last.text);
  }

  async attach(files: FileList | File[] | null | undefined): Promise<void> {
    const list = Array.from(files ?? []).filter((file) => file.type.startsWith('image/'));
    const room = MAX_CHAT_IMAGES - this.images().length;
    if (list.length > room) this.toast.warning(`Caben ${MAX_CHAT_IMAGES} imágenes por mensaje`);
    if (!list.length || this.uploading()) return;
    this.uploading.set(true);
    try {
      for (const file of list.slice(0, room)) {
        const ready = await prepareImage(file);
        if (!ready) {
          this.toast.warning('Una imagen no se pudo usar. Prueba con una JPG o PNG.');
          continue;
        }
        const image = await firstValueFrom(this.api.uploadImage(ready));
        this.uploaded.emit(image);
        this.images.update((current) => [...current, image]);
      }
    } catch (error) {
      this.toast.error(resolveHttpErrorMessage(error, 'No se pudo subir la imagen'));
    } finally {
      this.uploading.set(false);
    }
  }

  pick(event: Event): void {
    const field = event.target as HTMLInputElement;
    const files = Array.from(field.files ?? []);
    field.value = '';
    void this.attach(files);
  }

  paste(event: ClipboardEvent): void {
    if (!event.clipboardData?.files.length) return;
    event.preventDefault();
    void this.attach(event.clipboardData.files);
  }

  removeImage(id: string): void {
    this.images.update((list) => list.filter((image) => image.id !== id));
  }

  toggleDictation(): void {
    if (this.recording()) return this.stopDictation();
    const recognition = new (speech())();
    recognition.lang = 'es-MX';
    recognition.continuous = true;
    recognition.interimResults = true;
    const base = this.text().trim() ? `${this.text().trim()} ` : '';
    recognition.onresult = (event: any) => this.text.set(base + Array.from(event.results as ArrayLike<any>, (result) => result[0].transcript).join('').trim());
    recognition.onerror = (event: any) => {
      if (event?.error === 'not-allowed') this.toast.error('Permite el micrófono en el navegador para dictar.');
      this.recording.set(false);
    };
    recognition.onend = () => this.recording.set(false);
    this.recognition = recognition;
    recognition.start();
    this.recording.set(true);
  }

  private stopDictation(): void {
    this.recording.set(false);
    if (!this.recognition) return;
    // Un resultado tardío no debe volver a llenar la caja ya enviada.
    this.recognition.onresult = null;
    this.recognition.stop();
    this.recognition = null;
  }

  /** El mensaje regresa a la caja para no escribirlo otra vez. */
  private fail(message: string, text: string, images: UploadedImage[]): void {
    this.messages.update((list) => [...list.slice(0, -1), { role: 'assistant', text: message, images: [], failed: true }]);
    if (!this.text()) this.text.set(text);
    this.images.set(images);
  }

  private setSending(value: boolean): void {
    this.sending.set(value);
    this.working.emit(value);
  }
}

/** Web Speech API (Chrome y Edge). */
function speech(): any {
  const scope = window as any;
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}
