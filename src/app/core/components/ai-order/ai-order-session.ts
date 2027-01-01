import { Signal, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../services/auth.service';

export type ChatFileKind = 'image' | 'pdf' | 'sheet';

export interface ChatFile {
  name: string;
  kind: ChatFileKind;
  /** Vacía si la página se recargó: el archivo ya no está en el equipo. */
  url: string;
}

export interface ChatAttachment extends ChatFile {
  file: File;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  files: ChatFile[];
  error?: boolean;
}

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Conversación de «Crear orden con IA» (venta y compra). Vive fuera de la pantalla para no perderse al
 * cambiar de vista (tampoco si la IA seguía contestando) y se copia a este equipo por si se recarga la página.
 */
export abstract class AiOrderSession {
  private readonly auth = inject(AuthService);

  /** Nombre de la copia en el equipo. */
  protected abstract readonly prefix: string;
  /** El borrador trae algo además del chat. */
  protected abstract readonly hasDraft: Signal<boolean>;
  /** Borrador de la orden, listo para guardarse como JSON. */
  protected abstract snapshot(): Record<string, unknown>;
  /** Pone el borrador guardado; con `{}` queda vacío. */
  protected abstract load(saved: Record<string, any>): void;

  readonly messages = signal<ChatMessage[]>([]);
  readonly draft = signal('');
  readonly attachments = signal<ChatAttachment[]>([]);
  readonly sending = signal(false);
  /** Hay algo que perder. */
  readonly hasContent = computed(
    () => this.messages().length > 0 || this.hasDraft() || !!this.draft().trim() || this.attachments().length > 0,
  );
  /** Cambia al empezar otra conversación: una respuesta de la anterior se ignora. */
  turn = 0;
  private readonly objectUrls = new Set<string>();
  private owner: string | null = null;

  /** Deja la conversación del usuario actual; si cambió de usuario u organización, la limpia. */
  attach(): void {
    const key = this.key();
    if (key === this.owner) return;
    this.clearMemory();
    this.owner = key;
    this.restore();
  }

  trackUrl(url: string): void {
    this.objectUrls.add(url);
  }

  /** Copia al equipo. Los archivos no se guardan, solo su nombre. */
  persist(): void {
    if (!this.owner || this.owner !== this.key()) return;
    try {
      if (!this.hasContent()) {
        localStorage.removeItem(this.owner);
        return;
      }
      localStorage.setItem(
        this.owner,
        JSON.stringify({
          savedAt: Date.now(),
          messages: this.messages().map((message) => ({
            ...message,
            files: message.files.map((file) => ({ name: file.name, kind: file.kind, url: '' })),
          })),
          draft: this.draft(),
          ...this.snapshot(),
        }),
      );
    } catch {
      /* sin espacio en el equipo: queda en memoria */
    }
  }

  /** Empieza de cero: chat y borrador. */
  clear(): void {
    this.clearMemory();
    if (this.owner) localStorage.removeItem(this.owner);
  }

  private clearMemory(): void {
    this.turn += 1;
    this.messages.set([]);
    this.draft.set('');
    this.attachments.set([]);
    this.sending.set(false);
    this.load({});
    this.objectUrls.forEach((url) => URL.revokeObjectURL(url));
    this.objectUrls.clear();
  }

  private restore(): void {
    if (!this.owner) return;
    try {
      const saved = JSON.parse(localStorage.getItem(this.owner) || 'null');
      if (!saved || !(saved.savedAt > Date.now() - MAX_AGE_MS)) return;
      this.messages.set(Array.isArray(saved.messages) ? saved.messages : []);
      this.draft.set(String(saved.draft ?? ''));
      this.load(saved);
    } catch {
      /* copia dañada: se empieza de cero */
    }
  }

  private key(): string | null {
    const user = this.auth.user_info;
    return user?.tenant_id && user?.sub ? `${this.prefix}:${user.tenant_id}:${user.sub}` : null;
  }
}
