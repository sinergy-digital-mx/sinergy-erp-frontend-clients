import { Component, ElementRef, OnDestroy, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChevronRight, FileSpreadsheet, FileText, LucideAngularModule, Mic, MicOff, Paperclip, Send, Sparkles, X } from 'lucide-angular';
import { ToastService } from '../../services/toast.service';
import { downscaleImage } from '../../utils/image-downscale.util';
import { AiOrderSession, ChatFile, ChatFileKind } from './ai-order-session';

const MAX_ATTACHMENTS = 6;
const SHEET_RE = /\.(xlsx|xlsm|xls|csv|ods)$/i;

/** Web Speech API (Chrome/Edge: webkitSpeechRecognition). */
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: any) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: any) => void) | null;
};

/** Lo que se le manda a la IA en una vuelta. */
export interface AiOrderSentMessage {
  text: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  /** Fotos ya reducidas, PDF y hojas de cálculo. */
  files: { blob: Blob; name: string }[];
  /** `session.turn` al enviar: si ya cambió, la respuesta se ignora. */
  turn: number;
}

/**
 * Chat de «Crear orden con IA» (venta y compra): texto, voz, fotos, PDF y Excel. Solo junta el mensaje;
 * la página llama a la IA en `ask`, agrega la respuesta a `session.messages` y apaga `session.sending`.
 */
@Component({
  selector: 'app-ai-order-chat',
  imports: [FormsModule, LucideAngularModule],
  templateUrl: './ai-order-chat.component.html',
  styleUrl: './ai-order-chat.component.scss',
  host: {
    role: 'region',
    'aria-label': 'Chat con la IA',
    '[class.is-drag]': 'dragOver()',
    '(dragover)': 'onDragOver($event)',
    '(dragleave)': 'dragOver.set(false)',
    '(drop)': 'onDrop($event)',
  },
})
export class AiOrderChatComponent implements OnDestroy {
  readonly ChevronRight = ChevronRight;
  readonly FileSpreadsheet = FileSpreadsheet;
  readonly FileText = FileText;
  readonly Mic = Mic;
  readonly MicOff = MicOff;
  readonly Paperclip = Paperclip;
  readonly Send = Send;
  readonly Sparkles = Sparkles;
  readonly X = X;

  private readonly toast = inject(ToastService);

  readonly session = input.required<AiOrderSession>();
  /** Función y no evento: el mensaje se manda aunque se cambie de vista mientras se reducen las fotos. */
  readonly ask = input.required<(message: AiOrderSentMessage) => void>();
  readonly title = input.required<string>();
  readonly intro = input.required<string>();
  readonly examples = input<readonly string[]>([]);
  readonly pasteHint = input('');
  readonly placeholder = input.required<string>();
  /** Lo que dice mientras la IA trabaja. */
  readonly working = input.required<string>();
  readonly lineCount = input(0);
  readonly pendingCount = input(0);

  /** En pantallas angostas: ver la orden. */
  readonly review = output<void>();

  private readonly chatLog = viewChild.required<ElementRef<HTMLElement>>('chatLog');
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');
  private readonly messageInput = viewChild.required<ElementRef<HTMLTextAreaElement>>('messageInput');
  private readonly lightbox = viewChild<ElementRef<HTMLDialogElement>>('lightbox');

  readonly accept = 'image/*,.pdf,application/pdf,.xlsx,.xls,.xlsm,.csv,.ods';
  readonly dragOver = signal(false);
  /** Foto abierta en grande. */
  readonly preview = signal<string | null>(null);

  readonly speechSupported = !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  readonly recording = signal(false);
  private recognition: SpeechRecognitionLike | null = null;
  private speechBase = '';

  constructor() {
    effect(() => {
      if (this.session().messages().length || this.session().sending()) this.scrollToEnd();
    });
    effect(() => this.lightbox()?.nativeElement.showModal());
  }

  ngOnDestroy(): void {
    this.stopRecording();
  }

  scrollToEnd(): void {
    setTimeout(() => {
      const el = this.chatLog().nativeElement;
      el.scrollTop = el.scrollHeight;
    }, 30);
  }

  focus(): void {
    setTimeout(() => this.messageInput().nativeElement.focus(), 0);
  }

  onComposerKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send();
    }
  }

  /** La caja crece con el texto (hasta 160 px). */
  autoGrow(el: HTMLTextAreaElement): void {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  send(): void {
    const session = this.session();
    const text = session.draft().trim();
    const files = session.attachments();
    if (session.sending() || (!text && !files.length)) return;
    this.stopRecording();

    const history = session
      .messages()
      .filter((message) => !message.error && message.text)
      .map((message) => ({ role: message.role, text: message.text }));
    session.messages.update((list) => [
      ...list,
      { role: 'user', text, files: files.map(({ name, kind, url }) => ({ name, kind, url })) },
    ]);
    session.draft.set('');
    session.attachments.set([]);
    session.sending.set(true);
    this.messageInput().nativeElement.style.height = 'auto';

    const turn = session.turn;
    const ask = this.ask();
    void Promise.all(
      files.map(async (item) => ({
        blob: item.kind === 'image' ? await downscaleImage(item.file, 1800, 0.85) : item.file,
        name: item.kind === 'image' ? item.name.replace(/\.[^.]+$/, '') + '.jpg' : item.name,
      })),
    ).then((payload) => ask({ text, history, files: payload, turn }));
  }

  // ---------- Archivos ----------

  openFilePicker(): void {
    this.fileInput().nativeElement.click();
  }

  onFilesPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.addFiles(Array.from(input.files ?? []));
    input.value = '';
  }

  /** Ctrl+V de una captura o archivo en el cuadro de texto. */
  onPaste(event: ClipboardEvent): void {
    const files = Array.from(event.clipboardData?.files ?? []);
    if (!files.length) return;
    event.preventDefault();
    this.addFiles(files);
  }

  onDragOver(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    this.dragOver.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
    this.addFiles(Array.from(event.dataTransfer?.files ?? []));
  }

  removeAttachment(index: number): void {
    this.session().attachments.update((list) => list.filter((_, i) => i !== index));
  }

  /** Abre el archivo: la foto en grande; el PDF en otra pestaña. */
  openFile(file: ChatFile): void {
    if (!file.url) {
      this.toast.info('El archivo ya no está disponible: se recargó la página. Adjúntalo otra vez si lo necesitas.');
      return;
    }
    if (file.kind === 'image') this.preview.set(file.url);
    else if (file.kind === 'pdf') window.open(file.url, '_blank', 'noopener');
  }

  private addFiles(files: File[]): void {
    const accepted = files
      .map((file) => ({ file, kind: fileKind(file) }))
      .filter((item): item is { file: File; kind: ChatFileKind } => item.kind !== null);
    if (accepted.length < files.length) this.toast.warning('Solo se aceptan fotos, PDF y Excel (o CSV).');
    const room = MAX_ATTACHMENTS - this.session().attachments().length;
    if (accepted.length > room) this.toast.warning(`Máximo ${MAX_ATTACHMENTS} archivos por mensaje.`);
    const added = accepted.slice(0, Math.max(0, room)).map(({ file, kind }) => {
      const url = URL.createObjectURL(file);
      this.session().trackUrl(url);
      return { file, kind, name: file.name || 'archivo', url };
    });
    if (added.length) this.session().attachments.update((list) => [...list, ...added]);
    this.focus();
  }

  // ---------- Voz ----------

  toggleRecording(): void {
    if (this.recording()) {
      this.stopRecording();
      return;
    }
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) {
      this.toast.warning('Este navegador no permite dictar. Usa Chrome o Edge.');
      return;
    }
    const recognition: SpeechRecognitionLike = new Ctor();
    recognition.lang = 'es-MX';
    recognition.continuous = true;
    recognition.interimResults = true;
    this.speechBase = this.session().draft().trim() ? this.session().draft().trim() + ' ' : '';
    recognition.onresult = (event: any) => {
      let finalText = '';
      let interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) finalText += result[0].transcript;
        else interim += result[0].transcript;
      }
      this.session().draft.set((this.speechBase + finalText + interim).replace(/\s+/g, ' ').trimStart());
      this.autoGrow(this.messageInput().nativeElement);
    };
    recognition.onerror = (event: any) => {
      if (event?.error === 'not-allowed') this.toast.error('Permite el micrófono en el navegador para dictar.');
      this.recording.set(false);
    };
    recognition.onend = () => this.recording.set(false);
    this.recognition = recognition;
    recognition.start();
    this.recording.set(true);
  }

  private stopRecording(): void {
    if (!this.recognition) return;
    try {
      this.recognition.stop();
    } catch {
      /* ya se detuvo */
    }
    this.recognition = null;
    this.recording.set(false);
  }
}

function fileKind(file: File): ChatFileKind | null {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  if (SHEET_RE.test(file.name) || /spreadsheet|excel|csv/i.test(file.type)) return 'sheet';
  return null;
}
