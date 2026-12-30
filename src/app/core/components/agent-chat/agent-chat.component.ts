import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { SUBMODULES } from '../../config/submodules';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { AgentChatConfig, AgentLink, AgentSuggestion } from './agent-chat.model';
import { AgentChatService } from './agent-chat.service';

const MAX_FILES = 4;

/** Web Speech API (Chrome y Edge). */
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: any) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: any) => void) | null;
}

/**
 * Agente de IA de una pantalla: botón para el encabezado y panel lateral con el chat.
 *
 * <app-agent-chat pageActions [config]="agent()" (changed)="reload()" />
 *
 * El panel ocupa su propio lugar y no tapa nada: el layout le deja una columna a la derecha (`--agent-dock`, desde
 * 1280px) o una franja abajo (`--agent-dock-h`, en iPad), y la página se recorre. En celular ocupa toda la pantalla. Al confirmar una tarjeta sale `changed`. No sale si la empresa no tiene
 * prendido el submódulo «Asistente IA».
 */
@Component({
  selector: 'app-agent-chat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './agent-chat.component.html',
  styleUrl: './agent-chat.component.scss',
  host: { '(document:keydown.escape)': 'onEscape($event)' },
})
export class AgentChatComponent implements OnDestroy {
  private readonly service = inject(AgentChatService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly config = input.required<AgentChatConfig>();
  /** Se guardó un cambio: la pantalla debe volver a cargar. */
  readonly changed = output<void>();
  /** Se cerró el panel con el botón o con Esc. */
  readonly closed = output<void>();

  readonly enabled = inject(AuthService).hasFeature(SUBMODULES.aiAssistant);
  readonly open = computed(() => this.service.openPath() === this.config().path);
  readonly chat = computed(() => this.service.conversation(this.config().key));
  readonly files = signal<File[]>([]);
  readonly locked = computed(() => this.config().session?.locked() ?? false);
  readonly canSend = computed(() => !this.locked() && !this.chat().sending() && (!!this.chat().draft().trim() || this.files().length > 0));

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly launcher = viewChild<ElementRef<HTMLButtonElement>>('launcher');
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly box = viewChild<ElementRef<HTMLTextAreaElement>>('box');

  readonly speechSupported = typeof window !== 'undefined' && !!speechConstructor();
  readonly recording = signal(false);
  private recognition: SpeechRecognitionLike | null = null;

  constructor() {
    this.service.saved.pipe(takeUntilDestroyed()).subscribe((path) => {
      if (path === this.config().path) this.changed.emit();
    });
    const wide = computed(() => !!this.config().wide);
    // Le aparta su lugar en el layout mientras está abierto.
    effect((onCleanup) => {
      if (!this.enabled || !this.open()) return;
      const { style } = document.documentElement;
      const page = this.host.nativeElement.closest('.layout-main');
      style.setProperty('--agent-dock', wide() ? 'clamp(340px, 27vw, 460px)' : 'clamp(280px, 20vw, 340px)');
      style.setProperty('--agent-dock-h', wide() ? '52vh' : '44vh');
      // La franja de abajo empieza después del menú lateral.
      style.setProperty('--agent-dock-left', `${page?.getBoundingClientRect().left ?? 0}px`);
      notifyResize();
      onCleanup(() => {
        for (const name of ['--agent-dock', '--agent-dock-h', '--agent-dock-left']) style.removeProperty(name);
        notifyResize();
      });
    });
    // Baja al último mensaje al llegar uno nuevo y al abrir.
    effect(() => {
      const empty = this.chat().empty();
      this.chat().messages().length;
      this.chat().sending();
      const element = this.scroller()?.nativeElement;
      if (element && !empty) untracked(() => setTimeout(() => element.scrollTo({ top: element.scrollHeight })));
    });
    // La caja crece con lo escrito, hasta el tope del estilo.
    effect(() => {
      this.chat().draft();
      const element = this.box()?.nativeElement;
      if (!element) return;
      setTimeout(() => {
        element.style.height = 'auto';
        element.style.height = `${element.scrollHeight + 2}px`;
      });
    });
  }

  ngOnDestroy(): void {
    this.stopRecording();
  }

  toggle(): void {
    if (this.open()) {
      this.close();
      return;
    }
    this.service.openPath.set(this.config().path);
    setTimeout(() => (this.box()?.nativeElement ?? this.panel()?.nativeElement.querySelector('input'))?.focus());
  }

  close(): void {
    this.stopRecording();
    this.service.openPath.set(null);
    this.launcher()?.nativeElement.focus();
    this.closed.emit();
  }

  /** Esc cierra solo si se está escribiendo en el panel: una ventana de la página usa la misma tecla. */
  onEscape(event: Event): void {
    if (this.open() && this.panel()?.nativeElement.contains(event.target as Node)) this.close();
  }

  use(item: AgentSuggestion): void {
    const text = item.prompt ?? item.label;
    if (text.endsWith(' ')) {
      this.chat().draft.set(text);
      this.box()?.nativeElement.focus();
      return;
    }
    void this.chat().send(this.config(), text, []);
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    this.send();
  }

  send(): void {
    if (!this.canSend()) return;
    this.stopRecording();
    const chat = this.chat();
    const text = chat.draft().trim();
    const files = this.files();
    chat.draft.set('');
    this.files.set([]);
    void chat.send(this.config(), text, files);
  }

  async confirm(messageId: number, index: number): Promise<void> {
    const config = this.config();
    if (await this.chat().confirm(config, messageId, index)) this.service.saved.next(config.path);
  }

  go(link: AgentLink): void {
    // En celular el panel tapa toda la pantalla.
    if (window.innerWidth < 768) this.close();
    void this.router.navigateByUrl(link.url);
  }

  pick(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.addFiles([...(target.files ?? [])]);
    target.value = '';
  }

  /** Pegar una captura con Ctrl+V. */
  onPaste(event: ClipboardEvent): void {
    const files = [...(event.clipboardData?.files ?? [])];
    if (!files.length) return;
    event.preventDefault();
    this.addFiles(files);
  }

  removeFile(index: number): void {
    this.files.update((files) => files.filter((_, i) => i !== index));
  }

  toggleRecording(): void {
    if (this.recording()) {
      this.stopRecording();
      return;
    }
    const recognition = new (speechConstructor()!)();
    recognition.lang = 'es-MX';
    recognition.continuous = true;
    recognition.interimResults = true;
    const draft = this.chat().draft;
    const base = draft().trim() ? `${draft().trim()} ` : '';
    recognition.onresult = (event) => {
      const heard = Array.from(event.results as ArrayLike<any>, (result) => result[0].transcript).join('');
      draft.set((base + heard).replace(/\s+/g, ' '));
    };
    recognition.onerror = (event) => {
      if (event?.error === 'not-allowed') this.toast.error('Permite el micrófono en el navegador para dictar.');
      this.recording.set(false);
    };
    recognition.onend = () => this.recording.set(false);
    this.recognition = recognition;
    recognition.start();
    this.recording.set(true);
  }

  private stopRecording(): void {
    const recognition = this.recognition;
    this.recognition = null;
    this.recording.set(false);
    if (!recognition) return;
    // Un resultado tardío no debe volver a llenar la caja ya enviada.
    recognition.onresult = null;
    recognition.stop();
  }

  private addFiles(files: File[]): void {
    const valid = files.filter((file) => /^image\/(jpeg|png|webp|gif)$|^application\/pdf$/.test(file.type));
    if (valid.length < files.length) this.toast.error('Solo fotos o PDF');
    if (this.files().length + valid.length > MAX_FILES) this.toast.error(`Máximo ${MAX_FILES} archivos por mensaje`);
    this.files.update((current) => [...current, ...valid].slice(0, MAX_FILES));
  }
}

/** Tablas y ventanas que miden la pantalla se acomodan al ancho nuevo. */
function notifyResize(): void {
  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
}

function speechConstructor(): (new () => SpeechRecognitionLike) | undefined {
  const scope = window as any;
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}
