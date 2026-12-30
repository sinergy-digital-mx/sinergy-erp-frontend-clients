import { Injectable, inject } from '@angular/core';
import { Subject } from 'rxjs';
import { ToastItem } from '../../../core/models/toast.model';
import { ToastService } from '../../../core/services/toast.service';
import { SalesOrderAiSessionService } from './sales-order-ai-session.service';
import { SalesOrderDraftService } from './sales-order-draft.service';

/** Lo capturado, para seguir igual en la otra ventana. */
export interface OrderCapture {
  form: Record<string, unknown>;
  lines: unknown[];
  tab: 'data' | 'products';
}

/** Datos con los que se abre el alta en su propia ventana. */
export interface OrderWindowData {
  draftId?: string;
  capture: OrderCapture;
  [key: string]: unknown;
}

/** Aviso a las demás ventanas: se guardó una orden o cotización. */
export interface OrderWindowResult {
  windowId: string;
  kind: 'quotation' | 'sales-order';
  recordId: string | null;
  fromAi: boolean;
  toasts: Pick<ToastItem, 'type' | 'title' | 'message'>[];
}

const PREFIX = 'order-window:';

/**
 * Alta de órdenes y cotizaciones en una ventana del navegador aparte: se mueve a otra pantalla y deja
 * libre el sistema. Es una ventana normal (no la chica que flota) porque la captura usa listas y
 * diálogos que necesitan su propia página.
 */
@Injectable({ providedIn: 'root' })
export class OrderWindowService {
  private readonly drafts = inject(SalesOrderDraftService);
  private readonly ai = inject(SalesOrderAiSessionService);
  private readonly toast = inject(ToastService);
  private readonly channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('order-window');
  /** Ventanas que abrió esta página. */
  private readonly opened = new Set<string>();

  /** Se guardó algo en una ventana aparte. */
  readonly saved$ = new Subject<OrderWindowResult>();

  constructor() {
    this.channel?.addEventListener('message', (event: MessageEvent<OrderWindowResult>) => this.onSaved(event.data));
  }

  /** false = el navegador no dejó abrirla; la captura sigue donde estaba. */
  open(data: OrderWindowData): boolean {
    const id = this.drafts.newId();
    const key = PREFIX + id;
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {
      return false;
    }
    const width = Math.min(1200, screen.availWidth - 40);
    const height = Math.min(860, screen.availHeight - 80);
    const left = Math.round(window.screenX + Math.max(0, (window.outerWidth - width) / 2));
    const top = Math.round(window.screenY + Math.max(0, (window.outerHeight - height) / 2));
    const url = new URL(`order-window?id=${id}`, document.baseURI).href;
    const popup = window.open(url, key, `popup=yes,width=${width},height=${height},left=${left},top=${top}`);
    if (!popup) {
      localStorage.removeItem(key);
      return false;
    }
    popup.focus();
    this.opened.add(id);
    this.hideDraftWhileOpen(popup, data.draftId);
    return true;
  }

  /** En la ventana aparte: lee la captura. Pasa a la sesión de esa ventana para aguantar una recarga. */
  take(id: string): OrderWindowData | null {
    const key = PREFIX + id;
    try {
      const raw = localStorage.getItem(key) ?? sessionStorage.getItem(key);
      localStorage.removeItem(key);
      if (!raw) return null;
      sessionStorage.setItem(key, raw);
      return JSON.parse(raw) as OrderWindowData;
    } catch {
      return null;
    }
  }

  /** Guarda (o quita, con null) lo capturado en la sesión de la ventana aparte. */
  keep(id: string, data: OrderWindowData | null): void {
    try {
      if (data) sessionStorage.setItem(PREFIX + id, JSON.stringify(data));
      else sessionStorage.removeItem(PREFIX + id);
    } catch {
      // Sin espacio: una recarga abriría lo último que sí se guardó.
    }
  }

  announce(result: Omit<OrderWindowResult, 'toasts'>): void {
    const toasts = this.toast.items().map(({ type, title, message }) => ({ type, title, message }));
    this.channel?.postMessage({ ...result, toasts });
  }

  private onSaved(result: OrderWindowResult): void {
    // El aviso solo sale en la página que abrió la ventana; las listas se refrescan en todas.
    if (this.opened.delete(result.windowId)) {
      for (const item of result.toasts) {
        this.toast.notify({
          type: item.type,
          title: item.message ? item.title : undefined,
          message: item.message || item.title,
        });
      }
    }
    if (result.fromAi) this.ai.clear();
    if (result.kind === 'sales-order') this.drafts.created$.next();
    this.saved$.next(result);
  }

  /** Mientras la ventana está abierta, su borrador no sale como «Orden sin terminar». */
  private hideDraftWhileOpen(popup: Window, draftId?: string): void {
    if (!draftId) return;
    this.drafts.setAway(draftId, true);
    const timer = setInterval(() => {
      if (!popup.closed) return;
      clearInterval(timer);
      this.drafts.setAway(draftId, false);
    }, 1000);
  }
}
