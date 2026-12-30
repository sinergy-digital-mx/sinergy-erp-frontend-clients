import { Injectable, computed, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

/** Orden que se cerró sin terminar. Vive en este equipo, por usuario y organización. */
export interface SalesOrderDraft {
  id: string;
  savedAt: number;
  /** Lo que se ve en el aviso. */
  customerName: string;
  linesCount: number;
  total: number;
  /** Nació en «Crear orden con IA»: al crearla se limpia también esa conversación. */
  fromAi: boolean;
  form: Record<string, unknown>;
  lines: unknown[];
}

const PREFIX = 'so-drafts';
const MAX_DRAFTS = 5;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Borradores de órdenes de venta. Se guardan mientras se captura (no al cerrar), así también
 * sobreviven si el celular cierra la pestaña. Solo los usa la organización con la regla `keep_drafts`.
 */
@Injectable({ providedIn: 'root' })
export class SalesOrderDraftService {
  private readonly auth = inject(AuthService);
  private readonly rows = signal<SalesOrderDraft[]>([]);
  private loadedKey: string | null = null;
  /** Borrador abierto en la ventana: no sale en el aviso. */
  private readonly openId = signal<string | null>(null);

  /** Abiertos en su propia ventana: tampoco salen en el aviso. */
  private readonly awayIds = signal<ReadonlySet<string>>(new Set());

  readonly pending = computed(() =>
    this.rows().filter((row) => row.id !== this.openId() && !this.awayIds().has(row.id)),
  );

  /** Se creó una orden desde el aviso: la lista abierta se refresca. */
  readonly created$ = new Subject<void>();

  constructor() {
    // Otra pestaña guardó o descartó un borrador.
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event) => {
        if (event.key && event.key === this.loadedKey) this.reload();
      });
    }
  }

  /** Lee los del usuario actual (al entrar y al cambiar de usuario). */
  reload(): void {
    this.loadedKey = this.key();
    this.rows.set(this.read());
  }

  get(id: string): SalesOrderDraft | null {
    return this.read().find((row) => row.id === id) ?? null;
  }

  setOpen(id: string | null): void {
    this.openId.set(id);
  }

  setAway(id: string, away: boolean): void {
    const ids = new Set(this.awayIds());
    if (away) ids.add(id);
    else ids.delete(id);
    this.awayIds.set(ids);
  }

  save(draft: SalesOrderDraft): boolean {
    const others = this.read().filter((row) => row.id !== draft.id);
    return this.write([draft, ...others].slice(0, MAX_DRAFTS));
  }

  remove(id: string): void {
    const rows = this.read();
    if (rows.some((row) => row.id === id)) this.write(rows.filter((row) => row.id !== id));
  }

  newId(): string {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  private key(): string | null {
    const user = this.auth.user_info;
    return user?.tenant_id && user?.sub ? `${PREFIX}:${user.tenant_id}:${user.sub}` : null;
  }

  private read(): SalesOrderDraft[] {
    const key = this.key();
    if (!key) return [];
    try {
      const rows = JSON.parse(localStorage.getItem(key) || '[]');
      const limit = Date.now() - MAX_AGE_MS;
      return Array.isArray(rows)
        ? rows.filter((row) => row?.id && row?.form && Array.isArray(row?.lines) && row.savedAt > limit)
        : [];
    } catch {
      return [];
    }
  }

  private write(rows: SalesOrderDraft[]): boolean {
    const key = this.key();
    if (!key) return false;
    this.loadedKey = key;
    this.rows.set(rows);
    try {
      if (rows.length) localStorage.setItem(key, JSON.stringify(rows));
      else localStorage.removeItem(key);
      return true;
    } catch {
      // Sin espacio en el equipo: queda en memoria mientras no se recargue la página.
      return false;
    }
  }
}
