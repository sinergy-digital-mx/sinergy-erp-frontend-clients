import { Component, ElementRef, HostListener, computed, effect, input, output, signal } from '@angular/core';
import { VersionList } from '../../models/price-list-version.model';
import { ViewRow, ViewSlot, formatMoney, priceFromMargin } from '../../utils/price-update-calc';

/** Base de la fórmula de precio. */
export type FormulaBase = 'c1' | 'c2' | 'pc' | 'max' | 'previous' | 'current';
export type FormulaRounding = 'none' | 'int' | 'half' | 'ninety';

interface Suggestion {
  key: string;
  label: string;
  hint: string;
  value: number;
}

interface StoredFormula {
  base: FormulaBase;
  rounding: FormulaRounding;
}

const FORMULA_KEY = 'pu.priceFormula';

export const FORMULA_BASES: Array<{ key: FormulaBase; label: string; hint: string }> = [
  { key: 'c1', label: 'C1', hint: 'Última compra' },
  { key: 'c2', label: 'C2', hint: 'Compra anterior' },
  { key: 'pc', label: 'PC', hint: 'Promedio de C1 y C2' },
  { key: 'max', label: 'Mayor', hint: 'El mayor entre C1 y C2' },
  { key: 'previous', label: 'Anterior', hint: 'Precio de la versión anterior' },
  { key: 'current', label: 'Actual', hint: 'Precio que hoy se vende' },
];

export const FORMULA_ROUNDINGS: Array<{ key: FormulaRounding; label: string }> = [
  { key: 'none', label: 'Sin' },
  { key: 'int', label: '.00' },
  { key: 'half', label: '.50' },
  { key: 'ninety', label: '.90' },
];

/**
 * Asistente de precio que flota bajo la celda en edición:
 * sugeridos (varios valores), slider con marcas y fórmula (base + margen + redondeo).
 * No guarda: emite `preview` mientras se mueve y `apply` para guardar la celda.
 */
@Component({
  selector: 'app-price-assistant',
  standalone: true,
  templateUrl: './price-assistant.component.html',
  styleUrl: './price-assistant.component.scss',
})
export class PriceAssistantComponent {
  readonly row = input.required<ViewRow>();
  readonly slot = input.required<ViewSlot>();
  readonly list = input.required<VersionList>();
  readonly lists = input<VersionList[]>([]);
  /** Valor que hoy trae el editor de la celda. */
  readonly draft = input<number | null>(null);
  /** Posición fija bajo (o sobre) la celda. */
  readonly anchor = input<{ top: number; left: number; above: boolean } | null>(null);

  readonly preview = output<number>();
  readonly apply = output<number>();
  readonly cancel = output<void>();
  /** El foco salió del asistente y del editor: guarda lo que haya. */
  readonly leave = output<void>();

  readonly tab = signal<'suggested' | 'formula'>('suggested');
  readonly bases = FORMULA_BASES;
  readonly roundings = FORMULA_ROUNDINGS;
  readonly formulaBase = signal<FormulaBase>('pc');
  readonly rounding = signal<FormulaRounding>('none');
  readonly marginRaw = signal('');

  constructor(private readonly host: ElementRef<HTMLElement>) {
    const stored = readStored();
    if (stored) {
      this.formulaBase.set(stored.base);
      this.rounding.set(stored.rounding);
    }
    // Margen de la fórmula = margen de la lista al abrir cada celda.
    effect(() => {
      const margin = this.list().margin_percent;
      this.marginRaw.set(margin == null ? '' : String(margin));
    });
  }

  private readonly baseFactor = computed(() => this.row().uoms[0]?.factor ?? 1);

  /** Costo de la unidad de la celda (PC convertido). */
  readonly unitCost = computed(() => {
    const average = this.row().average;
    return average == null ? null : priceFromMargin(average, 0, this.slot().factor, this.baseFactor());
  });

  readonly reference = computed(() => this.slot().previous ?? this.slot().current ?? null);

  readonly suggestions = computed<Suggestion[]>(() => {
    const row = this.row();
    const slot = this.slot();
    const list = this.list();
    const margin = list.margin_percent;
    const out: Suggestion[] = [];
    const push = (key: string, label: string, hint: string, value: number | null) => {
      if (value == null || !Number.isFinite(value) || value <= 0) return;
      if (out.some((item) => Math.abs(item.value - value) < 0.005)) return;
      out.push({ key, label, hint, value: round2(value) });
    };
    const withMargin = (cost: number | null) =>
      cost == null || margin == null ? null : priceFromMargin(cost, margin, slot.factor, this.baseFactor());

    push('margin', `Margen ${list.label}`, `PC + ${margin ?? 0}%`, slot.calculated);
    push('previous', 'Anterior', 'Versión anterior', slot.previous);
    push('current', 'Actual', 'Lo que hoy se vende', slot.current);
    push('c1', 'C1 + margen', `Última compra + ${margin ?? 0}%`, withMargin(row.cost1));
    push('c2', 'C2 + margen', `Compra anterior + ${margin ?? 0}%`, withMargin(row.cost2));
    const maxCost = row.cost1 != null || row.cost2 != null ? Math.max(row.cost1 ?? 0, row.cost2 ?? 0) : null;
    push('max', 'Mayor costo', `Mayor de C1/C2 + ${margin ?? 0}%`, withMargin(maxCost));
    if (slot.calculated != null) {
      push('round', 'Redondeado', 'Margen a .00 arriba', Math.ceil(slot.calculated));
    }
    // El mismo producto y unidad en otras listas.
    for (const other of this.lists()) {
      if (other.id === list.id) continue;
      const price = row.prices.find(
        (item) => item.price_list_id === other.id && item.product_uom_id === slot.uomId,
      )?.price;
      push(`list:${other.id}`, `= ${other.label}`, other.name, price ?? null);
    }
    return out;
  });

  /** Rango del slider: alrededor de los sugeridos. */
  readonly range = computed(() => {
    const values = this.suggestions().map((item) => item.value);
    const draft = this.draft();
    if (draft != null) values.push(draft);
    const cost = this.unitCost();
    if (!values.length) return { min: 0, max: 100, step: 0.5 };
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const pad = Math.max((hi - lo) * 0.35, hi * 0.12, 1);
    const min = Math.max(cost != null ? Math.min(cost, lo - pad) : lo - pad, 0);
    const max = hi + pad;
    const step = max > 500 ? 1 : max > 50 ? 0.5 : 0.1;
    return { min: floorTo(min, step), max: ceilTo(max, step), step };
  });

  readonly ticks = computed(() => {
    const { min, max } = this.range();
    const span = max - min || 1;
    return this.suggestions().map((item) => ({ ...item, pct: ((item.value - min) / span) * 100 }));
  });

  readonly costPct = computed(() => {
    const cost = this.unitCost();
    const { min, max } = this.range();
    return cost == null || cost < min ? null : ((cost - min) / (max - min || 1)) * 100;
  });

  readonly current = computed(() => this.draft() ?? this.slot().calculated ?? this.reference() ?? 0);

  readonly marginText = computed(() => marginLabel(this.current(), this.unitCost()));
  readonly deltaText = computed(() => deltaLabel(this.current(), this.reference()));
  readonly deltaTone = computed(() => toneOf(this.current(), this.reference()));

  /** Costo/precio de la base elegida, en la unidad de la celda. */
  readonly formulaBaseValue = computed(() => {
    const row = this.row();
    const slot = this.slot();
    const toUnit = (cost: number | null) =>
      cost == null ? null : priceFromMargin(cost, 0, slot.factor, this.baseFactor());
    switch (this.formulaBase()) {
      case 'c1':
        return toUnit(row.cost1);
      case 'c2':
        return toUnit(row.cost2);
      case 'pc':
        return toUnit(row.average);
      case 'max':
        return row.cost1 == null && row.cost2 == null ? null : toUnit(Math.max(row.cost1 ?? 0, row.cost2 ?? 0));
      case 'previous':
        return slot.previous;
      case 'current':
        return slot.current ?? slot.price;
    }
  });

  readonly formulaMargin = computed(() => {
    const value = Number(String(this.marginRaw()).replace(',', '.'));
    return Number.isFinite(value) ? value : 0;
  });

  readonly formulaResult = computed(() => {
    const base = this.formulaBaseValue();
    if (base == null) return null;
    return roundPrice(base * (1 + this.formulaMargin() / 100), this.rounding());
  });

  readonly formulaText = computed(() => {
    const base = this.bases.find((item) => item.key === this.formulaBase());
    const sign = this.formulaMargin() >= 0 ? '+' : '−';
    const rounding = this.rounding() === 'none' ? '' : ` · redondeo ${this.roundings.find((r) => r.key === this.rounding())?.label}`;
    return `${base?.label} ${sign} ${Math.abs(this.formulaMargin())}%${rounding}`;
  });

  money(value: number | null): string {
    return formatMoney(value);
  }

  chipDelta(value: number): string {
    return deltaLabel(value, this.reference());
  }

  chipTone(value: number): string {
    return toneOf(value, this.reference());
  }

  isActive(value: number): boolean {
    const draft = this.draft();
    return draft != null && Math.abs(draft - value) < 0.005;
  }

  pick(value: number): void {
    this.preview.emit(round2(value));
  }

  onSlide(raw: string): void {
    this.preview.emit(round2(Number(raw)));
  }

  nudge(delta: number): void {
    this.preview.emit(round2(Math.max(this.current() + delta, 0)));
  }

  setBase(base: FormulaBase): void {
    this.formulaBase.set(base);
    this.store();
    this.previewFormula();
  }

  setRounding(rounding: FormulaRounding): void {
    this.rounding.set(rounding);
    this.store();
    this.previewFormula();
  }

  setMargin(raw: string): void {
    this.marginRaw.set(raw);
    this.previewFormula();
  }

  previewFormula(): void {
    const result = this.formulaResult();
    if (result != null) this.preview.emit(result);
  }

  confirm(value?: number | null): void {
    const target = value ?? this.draft();
    if (target != null && target > 0) this.apply.emit(round2(target));
  }

  /** Los botones no le quitan el foco a la celda (sí el slider y el margen). */
  onMouseDown(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (target.tagName !== 'INPUT') event.preventDefault();
  }

  onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancel.emit();
    } else if (event.key === 'Enter' && (event.target as HTMLElement).tagName !== 'BUTTON') {
      event.preventDefault();
      this.confirm();
    }
  }

  /** Si el foco sale del asistente y no regresa al editor, guarda. */
  @HostListener('focusout', ['$event'])
  onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as HTMLElement | null;
    if (next && (this.host.nativeElement.contains(next) || next.classList.contains('pv-editor'))) return;
    this.leave.emit();
  }

  private store(): void {
    try {
      localStorage.setItem(FORMULA_KEY, JSON.stringify({ base: this.formulaBase(), rounding: this.rounding() }));
    } catch {
      /* sin almacenamiento */
    }
  }
}

function readStored(): StoredFormula | null {
  try {
    const raw = JSON.parse(localStorage.getItem(FORMULA_KEY) || 'null');
    if (raw && FORMULA_BASES.some((b) => b.key === raw.base) && FORMULA_ROUNDINGS.some((r) => r.key === raw.rounding)) {
      return raw as StoredFormula;
    }
  } catch {
    /* ignorar */
  }
  return null;
}

export function roundPrice(value: number, rounding: FormulaRounding): number {
  switch (rounding) {
    case 'int':
      return Math.ceil(value - 0.0001);
    case 'half':
      return Math.ceil(value * 2 - 0.0001) / 2;
    case 'ninety': {
      const whole = Math.floor(value);
      return value - whole <= 0.9 + 0.0001 ? whole + 0.9 : whole + 1.9;
    }
    default:
      return round2(value);
  }
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function floorTo(value: number, step: number): number {
  return Math.floor(value / step) * step;
}

function ceilTo(value: number, step: number): number {
  return Math.ceil(value / step) * step;
}

function marginLabel(price: number, cost: number | null): string {
  if (cost == null || cost <= 0) return 'Sin costo';
  const pct = ((price - cost) / cost) * 100;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% sobre costo`;
}

function deltaLabel(price: number, reference: number | null): string {
  if (reference == null || reference <= 0) return 'nuevo';
  const pct = ((price - reference) / reference) * 100;
  if (Math.abs(pct) < 0.05) return '= anterior';
  return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

function toneOf(price: number, reference: number | null): string {
  if (reference == null || reference <= 0) return 'new';
  const pct = ((price - reference) / reference) * 100;
  return Math.abs(pct) < 0.05 ? 'flat' : pct > 0 ? 'up' : 'down';
}
