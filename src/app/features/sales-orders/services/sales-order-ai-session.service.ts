import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { AiOrderCustomer, AiOrderLine } from '../../../core/services/ai.service';
import { SalesOrderSaleScope } from '../models/sales-order.model';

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

/** Datos de la orden (los mismos del alta, con las reglas de Configuración › Órdenes de venta). */
export interface AiOrderData {
  expected_delivery_date: string;
  expected_delivery_time: string;
  fiscal_configuration_id: string;
  billing_branch_id: string;
  sale_scope: SalesOrderSaleScope;
  currency: 'MXN' | 'USD';
  requires_selection_assembly: boolean;
  for_shipping: boolean;
  route_id: string;
  notes: string;
}

function emptyOrder(): AiOrderData {
  return {
    expected_delivery_date: '',
    expected_delivery_time: '',
    fiscal_configuration_id: '',
    billing_branch_id: '',
    sale_scope: 'inventory',
    currency: 'MXN',
    requires_selection_assembly: false,
    for_shipping: false,
    route_id: '',
    notes: '',
  };
}

const PREFIX = 'so-ai-draft';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Conversación de «Crear orden con IA». Vive fuera de la pantalla para no perderse al cambiar de
 * vista (tampoco si la IA seguía contestando) y se copia a este equipo por si se recarga la página.
 */
@Injectable({ providedIn: 'root' })
export class SalesOrderAiSessionService {
  private readonly auth = inject(AuthService);

  readonly messages = signal<ChatMessage[]>([]);
  readonly lines = signal<AiOrderLine[]>([]);
  readonly draft = signal('');
  readonly attachments = signal<ChatAttachment[]>([]);
  readonly sending = signal(false);
  readonly customer = signal<AiOrderCustomer | null>(null);
  readonly customerOptions = signal<AiOrderCustomer[]>([]);
  readonly customerHint = signal<string | null>(null);
  readonly order = signal<AiOrderData>(emptyOrder());
  /** Hay algo que perder. */
  readonly hasContent = computed(
    () => this.messages().length > 0 || this.lines().length > 0 || !!this.draft().trim() || this.attachments().length > 0,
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
          lines: this.lines(),
          draft: this.draft(),
          customer: this.customer(),
          customerOptions: this.customerOptions(),
          customerHint: this.customerHint(),
          order: this.order(),
        }),
      );
    } catch {
      /* sin espacio en el equipo: queda en memoria */
    }
  }

  /** Empieza de cero. Conserva los datos de la orden que no dependen del pedido. */
  clear(): void {
    this.clearMemory();
    if (this.owner) localStorage.removeItem(this.owner);
  }

  private clearMemory(): void {
    this.turn += 1;
    this.messages.set([]);
    this.lines.set([]);
    this.draft.set('');
    this.attachments.set([]);
    this.sending.set(false);
    this.customer.set(null);
    this.customerOptions.set([]);
    this.customerHint.set(null);
    this.order.set(emptyOrder());
    this.objectUrls.forEach((url) => URL.revokeObjectURL(url));
    this.objectUrls.clear();
  }

  private restore(): void {
    if (!this.owner) return;
    try {
      const saved = JSON.parse(localStorage.getItem(this.owner) || 'null');
      if (!saved || !(saved.savedAt > Date.now() - MAX_AGE_MS)) return;
      this.messages.set(Array.isArray(saved.messages) ? saved.messages : []);
      this.lines.set(Array.isArray(saved.lines) ? saved.lines : []);
      this.draft.set(String(saved.draft ?? ''));
      this.customer.set(saved.customer ?? null);
      this.customerOptions.set(Array.isArray(saved.customerOptions) ? saved.customerOptions : []);
      this.customerHint.set(saved.customerHint ?? null);
      this.order.set({ ...emptyOrder(), ...(saved.order ?? {}) });
    } catch {
      /* copia dañada: se empieza de cero */
    }
  }

  private key(): string | null {
    const user = this.auth.user_info;
    return user?.tenant_id && user?.sub ? `${PREFIX}:${user.tenant_id}:${user.sub}` : null;
  }
}
