import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';

export const VIEW_COLORS = [
  { key: 'red', label: 'Rojo', soft: '#fee2e2', solid: '#ef4444' },
  { key: 'orange', label: 'Naranja', soft: '#ffedd5', solid: '#f97316' },
  { key: 'amber', label: 'Amarillo', soft: '#fef3c7', solid: '#eab308' },
  { key: 'green', label: 'Verde', soft: '#dcfce7', solid: '#22c55e' },
  { key: 'blue', label: 'Azul', soft: '#dbeafe', solid: '#3b82f6' },
  { key: 'violet', label: 'Morado', soft: '#ede9fe', solid: '#8b5cf6' },
  { key: 'pink', label: 'Rosa', soft: '#fce7f3', solid: '#ec4899' },
] as const;

export type ViewColorsKey = 'sales-order-list' | 'sales-order-detail';

export interface ViewColorSettings {
  /** Columna → color. */
  columns: Record<string, string>;
  /** `columna:valor` → color; `row` pinta toda la fila. */
  values: Record<string, { color: string; row?: boolean }>;
}

const EMPTY: ViewColorSettings = { columns: {}, values: {} };
const SOFT = new Map<string, string>(VIEW_COLORS.map((color) => [color.key, color.soft]));

/** Colores que cada usuario elige para la lista y el detalle de órdenes. Se guardan en su cuenta. */
@Injectable({ providedIn: 'root' })
export class ViewColorsService {
  private readonly http = inject(HttpClient);
  private readonly state: Record<ViewColorsKey, ReturnType<typeof signal<ViewColorSettings>>> = {
    'sales-order-list': signal<ViewColorSettings>(EMPTY),
    'sales-order-detail': signal<ViewColorSettings>(EMPTY),
  };

  settings(view: ViewColorsKey): ViewColorSettings {
    return this.state[view]();
  }

  load(view: ViewColorsKey): Observable<ViewColorSettings> {
    return this.http.get<{ settings: Partial<ViewColorSettings> | null }>(this.url(view)).pipe(
      map((response) => ({ columns: response?.settings?.columns ?? {}, values: response?.settings?.values ?? {} })),
      catchError(() => of(EMPTY)),
      tap((settings) => this.state[view].set(settings)),
    );
  }

  save(view: ViewColorsKey, settings: ViewColorSettings): Observable<unknown> {
    return this.http.put(this.url(view), { settings }).pipe(tap(() => this.state[view].set(settings)));
  }

  /**
   * Fondo de una celda. `values` = valor de cada columna en ese renglón.
   * Gana el color de toda la fila, luego el del valor y al final el de la columna.
   */
  cell(view: ViewColorsKey, column: string, values: Record<string, string>): string | null {
    const settings = this.state[view]();
    const own = settings.values[`${column}:${values[column]}`];
    return this.row(view, values) ?? this.soft(own?.color) ?? this.soft(settings.columns[column]);
  }

  row(view: ViewColorsKey, values: Record<string, string>): string | null {
    const rules = this.state[view]().values;
    for (const column of Object.keys(values)) {
      const rule = rules[`${column}:${values[column]}`];
      if (rule?.row) return this.soft(rule.color);
    }
    return null;
  }

  private soft(key?: string): string | null {
    return (key && SOFT.get(key)) || null;
  }

  private url(view: ViewColorsKey): string {
    return `${environment.api}/tenant/user-view-settings/${view}`;
  }
}
