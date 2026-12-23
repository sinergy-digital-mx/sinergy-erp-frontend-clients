import { Component, ElementRef, computed, effect, inject, output, signal } from '@angular/core';
import { formatPosMoney, formatPosUsd } from '../../models/pos-daily-shift.model';

export type CashCurrency = 'MXN' | 'USD';

export interface CashCountDenomination {
  currency: CashCurrency;
  denomination: number;
  bill_count: number;
}

export interface CashCountValue {
  mxn: number;
  usd: number;
  denominations: CashCountDenomination[];
}

interface CashGroup {
  label: string;
  values: number[];
}

/** Billetes y monedas de cada moneda; los centavos se escriben a mano. */
const GROUPS: Record<CashCurrency, CashGroup[]> = {
  MXN: [
    { label: 'Billetes', values: [1000, 500, 200, 100, 50, 20] },
    { label: 'Monedas', values: [10, 5, 2, 1] },
  ],
  USD: [{ label: 'Billetes', values: [100, 50, 20, 10, 5, 1] }],
};

/** Con mouse y teclado el foco empieza en el primer billete; en pantallas táctiles no se abre el teclado solo. */
export function cashCountAutoFocus(): string {
  return window.matchMedia('(pointer: fine)').matches ? '.cc-input' : 'dialog';
}

/**
 * Contador de efectivo (corte parcial y cierre): pesos y dólares lado a lado con su total,
 * billetes, monedas y centavos. Se captura escribiendo, con − / + o con ↑ / ↓; Tab o Enter pasan al siguiente.
 */
@Component({
  selector: 'app-cash-count',
  standalone: true,
  templateUrl: './cash-count.component.html',
  styleUrl: './cash-count.component.scss',
})
export class CashCountComponent {
  readonly countChange = output<CashCountValue>();

  readonly boxes: ReadonlyArray<{ currency: CashCurrency; title: string; groups: CashGroup[] }> = [
    { currency: 'MXN', title: 'Pesos', groups: GROUPS.MXN },
    { currency: 'USD', title: 'Dólares', groups: GROUPS.USD },
  ];
  readonly counts = signal<Record<string, number>>({});
  readonly cents = signal<Record<CashCurrency, string>>({ MXN: '', USD: '' });

  readonly totalMxn = computed(() => this.total('MXN'));
  readonly totalUsd = computed(() => this.total('USD'));

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    effect(() => {
      this.countChange.emit({ mxn: this.totalMxn(), usd: this.totalUsd(), denominations: this.denominations() });
    });
  }

  count(currency: CashCurrency, value: number): number {
    return this.counts()[`${currency}-${value}`] ?? 0;
  }

  /** Solo piezas enteras: lo que no es dígito se quita al escribir. */
  onCount(currency: CashCurrency, value: number, field: HTMLInputElement): void {
    const digits = field.value.replace(/\D/g, '');
    if (digits !== field.value) field.value = digits;
    this.counts.update((map) => ({ ...map, [`${currency}-${value}`]: Number(digits) || 0 }));
  }

  step(currency: CashCurrency, value: number, delta: number): void {
    const key = `${currency}-${value}`;
    this.counts.update((map) => ({ ...map, [key]: Math.max(0, (map[key] ?? 0) + delta) }));
  }

  /** ↑ / ↓ (o + / −) suman o restan una pieza. Enter pasa al siguiente campo, igual que Tab; con Shift regresa. */
  onKey(event: KeyboardEvent, currency?: CashCurrency, value?: number): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      const fields = Array.from(this.host.nativeElement.querySelectorAll<HTMLInputElement>('.cc-input'));
      fields[fields.indexOf(event.target as HTMLInputElement) + (event.shiftKey ? -1 : 1)]?.focus();
      return;
    }
    const delta = ['ArrowUp', '+'].includes(event.key) ? 1 : ['ArrowDown', '-'].includes(event.key) ? -1 : 0;
    if (!delta || !currency || value == null) return;
    event.preventDefault();
    this.step(currency, value, delta);
  }

  totalOf(currency: CashCurrency): number {
    return currency === 'USD' ? this.totalUsd() : this.totalMxn();
  }

  setCents(currency: CashCurrency, raw: unknown): void {
    this.cents.update((map) => ({ ...map, [currency]: raw == null ? '' : String(raw) }));
  }

  centsValue(currency: CashCurrency): number {
    const n = Number(String(this.cents()[currency] ?? '').trim().replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? round(n) : 0;
  }

  label(currency: CashCurrency, value: number): string {
    return currency === 'USD' ? `USD ${value}` : `$${value.toLocaleString('es-MX')}`;
  }

  money(currency: CashCurrency, value: number): string {
    return currency === 'USD' ? formatPosUsd(value) : formatPosMoney(value);
  }

  private total(currency: CashCurrency): number {
    const pieces = GROUPS[currency]
      .flatMap((group) => group.values)
      .reduce((sum, value) => sum + value * this.count(currency, value), 0);
    return round(pieces + this.centsValue(currency));
  }

  private denominations(): CashCountDenomination[] {
    const rows: CashCountDenomination[] = [];
    for (const currency of ['MXN', 'USD'] as CashCurrency[]) {
      for (const value of GROUPS[currency].flatMap((group) => group.values)) {
        const count = this.count(currency, value);
        if (count > 0) rows.push({ currency, denomination: value, bill_count: count });
      }
      const cents = this.centsValue(currency);
      if (cents > 0) rows.push({ currency, denomination: cents, bill_count: 1 });
    }
    return rows;
  }
}

function round(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
