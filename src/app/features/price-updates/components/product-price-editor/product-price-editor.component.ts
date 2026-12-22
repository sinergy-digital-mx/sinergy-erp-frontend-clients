import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnInit,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { VersionList } from '../../models/price-list-version.model';
import {
  ViewRow,
  ViewSlot,
  automaticBaseCost,
  editorValue,
  formatMoney,
  parseAmount,
  priceFromMargin,
} from '../../utils/price-update-calc';

/** Posición de la ventana respecto a la celda que se tocó. */
export interface EditorAnchor {
  top: number;
  left: number;
  above: boolean;
  maxHeight: number;
  width: number;
  /** Posición de la flecha dentro de la ventana, apuntando a la columna. */
  caret: number;
}

/** Cambios del producto que se guardan juntos. */
export interface ProductPriceChanges {
  /** Costo base. `null` = automático; ausente = sin cambio. */
  average_cost?: number | null;
  prices: Array<{ price_list_id: string; product_uom_id: string; price: number }>;
}

/** Campo que recibe el foco: `base` o la clave de la celda (lista:unidad). */
export type EditorFocus = string;

const EPSILON = 0.0001;

interface EditorList {
  list: VersionList;
  slots: ViewSlot[];
}

/**
 * Ventana para editar un producto: costo base y precio en cada lista visible.
 * Al cambiar el base se recalculan las listas con margen; después cada precio se ajusta a mano.
 * Guarda todo junto: con Enter, con el botón o al tocar fuera. Esc cancela.
 */
@Component({
  selector: 'app-product-price-editor',
  standalone: true,
  templateUrl: './product-price-editor.component.html',
  styleUrl: './product-price-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductPriceEditorComponent implements OnInit {
  readonly row = input.required<ViewRow>();
  /** Listas visibles en la hoja, en el mismo orden. */
  readonly lists = input.required<VersionList[]>();
  readonly focusKey = input.required<EditorFocus>();
  readonly anchor = input<EditorAnchor | null>(null);
  /** Listas editables que no se ven y también se recalculan con el base. */
  readonly hiddenLists = input(0);

  readonly save = output<ProductPriceChanges>();
  readonly closed = output<void>();

  readonly baseText = signal('');
  readonly priceTexts = signal<Record<string, string>>({});
  /** Margen que se está escribiendo (los demás se calculan del precio). */
  readonly marginEdit = signal<{ listId: string; text: string } | null>(null);
  readonly error = signal<string | null>(null);

  readonly groups = computed<EditorList[]>(() => {
    const slots = this.row().slots;
    return this.lists().map((list) => ({
      list,
      slots: slots.filter((slot) => slot.listId === list.id && slot.uomId),
    }));
  });

  readonly automaticBase = computed(() => {
    const row = this.row();
    return automaticBaseCost(row.previousAverage, row.cost1, row.cost2);
  });

  /** Costo base que se usaría al guardar. */
  readonly base = computed<number | null>(() => {
    const parsed = parseAmount(this.baseText());
    if (parsed === 'invalid') return null;
    return parsed ?? this.automaticBase();
  });

  readonly baseChanged = computed(() => !same(this.base(), this.row().average));
  readonly baseDelta = computed(() => delta(this.base(), this.row().previousAverage));

  constructor(private readonly host: ElementRef<HTMLElement>) {
    // Al abrir, o al tocar otra columna del mismo producto, el foco va a ese campo.
    effect(() => {
      const key = this.focusKey();
      setTimeout(() => {
        const field = this.host.nativeElement.querySelector<HTMLInputElement>(`[data-field="${key}"]`);
        field?.focus();
        field?.select();
      });
    });
  }

  ngOnInit(): void {
    const row = this.row();
    this.baseText.set(editorValue(row.average));
    this.priceTexts.set(this.savedTexts());
  }

  money(value: number | null): string {
    return formatMoney(value);
  }

  setBase(raw: string): void {
    this.error.set(null);
    this.baseText.set(raw);
    if (parseAmount(raw) === 'invalid') return;
    const saved = this.savedTexts();
    const next = { ...this.priceTexts() };
    for (const { list, slots } of this.groups()) {
      if (!list.editable || list.margin_percent == null) continue;
      for (const slot of slots) {
        // Si regresa al base guardado, regresan también los precios guardados.
        next[slot.key] = this.baseChanged() ? editorValue(this.marginPrice(list, slot)) : saved[slot.key];
      }
    }
    this.priceTexts.set(next);
  }

  setPrice(slot: ViewSlot, raw: string): void {
    this.error.set(null);
    this.priceTexts.update((texts) => ({ ...texts, [slot.key]: raw }));
  }

  /** El margen escrito fija el precio de todas las unidades de la lista. */
  setMargin(group: EditorList, raw: string): void {
    this.error.set(null);
    this.marginEdit.set({ listId: group.list.id, text: raw });
    const base = this.base();
    const margin = Number(raw.trim().replace(',', '.'));
    if (!raw.trim() || !Number.isFinite(margin) || margin < -100 || base == null) return;
    const next = { ...this.priceTexts() };
    for (const slot of group.slots) {
      next[slot.key] = editorValue(priceFromMargin(base, margin, slot.factor, this.baseFactor()));
    }
    this.priceTexts.set(next);
  }

  /** Margen real del precio escrito sobre el costo base. */
  marginText(group: EditorList): string {
    const edit = this.marginEdit();
    if (edit?.listId === group.list.id) return edit.text;
    const base = this.base();
    for (const slot of group.slots) {
      const price = this.priceOf(slot);
      if (price == null || base == null || base <= 0) continue;
      const cost = priceFromMargin(base, 0, slot.factor, this.baseFactor());
      if (cost > 0) return String(Number((((price - cost) / cost) * 100).toFixed(1)));
    }
    return '';
  }

  /** Precio que da el margen de la lista, si es distinto al escrito. */
  suggested(list: VersionList, slot: ViewSlot): number | null {
    const price = this.marginPrice(list, slot);
    return price == null || same(price, this.priceOf(slot)) ? null : price;
  }

  priceDelta(slot: ViewSlot): { text: string; tone: string } | null {
    return delta(this.priceOf(slot), slot.previous ?? slot.current);
  }

  placeholder(slot: ViewSlot): string {
    return slot.current == null ? '' : editorValue(slot.current);
  }

  usePrice(slot: ViewSlot, price: number): void {
    this.setPrice(slot, editorValue(price));
  }

  onBaseKey(event: KeyboardEvent): void {
    this.nudge(event, (raw) => this.setBase(raw));
  }

  onPriceKey(event: KeyboardEvent, slot: ViewSlot): void {
    this.nudge(event, (raw) => this.setPrice(slot, raw));
  }

  /** ↑↓ suben o bajan 1 (Shift 10, Alt 0.10). */
  private nudge(event: KeyboardEvent, apply: (raw: string) => void): void {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const parsed = parseAmount((event.target as HTMLInputElement).value);
    const from = typeof parsed === 'number' ? parsed : 0;
    const step = event.shiftKey ? 10 : event.altKey ? 0.1 : 1;
    const value = Math.max(from + (event.key === 'ArrowUp' ? step : -step), 0);
    apply(String(Math.round(value * 100) / 100));
  }

  submit(): boolean {
    const changes = this.collect();
    if (!changes) return false;
    if (changes.average_cost === undefined && !changes.prices.length) this.closed.emit();
    else this.save.emit(changes);
    return true;
  }

  onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closed.emit();
    } else if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT') {
      event.preventDefault();
      this.submit();
    }
  }

  /** Tocar fuera guarda; las celdas del mismo producto solo mueven el foco. */
  @HostListener('document:mousedown', ['$event'])
  onOutside(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (this.host.nativeElement.contains(target)) return;
    if (target.closest<HTMLElement>('[data-edit-row]')?.dataset['editRow'] === this.row().id) return;
    this.submit();
  }

  /** Junta lo que cambió. `null` = hay un valor inválido y se avisa en la ventana. */
  private collect(): ProductPriceChanges | null {
    const row = this.row();
    const base = parseAmount(this.baseText());
    if (base === 'invalid') return this.fail('Escribe un costo base válido.');

    const prices: ProductPriceChanges['prices'] = [];
    for (const { list, slots } of this.groups()) {
      if (!list.editable) continue;
      for (const slot of slots) {
        const price = parseAmount(this.priceTexts()[slot.key] ?? '');
        // Lo que quedaría sin mandar este precio: el del margen si cambió el base, o el guardado.
        const calculated = this.baseChanged() ? this.marginPrice(list, slot) : null;
        const expected = calculated ?? slot.price;
        if (price === 'invalid' || (price == null && expected != null)) {
          return this.fail(`Escribe un precio válido en ${list.name} (${slot.uomName}).`);
        }
        if (price != null && !same(price, expected)) {
          prices.push({ price_list_id: list.id, product_uom_id: slot.uomId as string, price });
        }
      }
    }

    const changes: ProductPriceChanges = { prices };
    const cleared = base == null && row.averageManual;
    if (cleared || (base != null && !same(base, row.average))) changes.average_cost = base;
    return changes;
  }

  private fail(message: string): null {
    this.error.set(message);
    return null;
  }

  private savedTexts(): Record<string, string> {
    return Object.fromEntries(this.row().slots.map((slot) => [slot.key, editorValue(slot.price)]));
  }

  private priceOf(slot: ViewSlot): number | null {
    const parsed = parseAmount(this.priceTexts()[slot.key] ?? '');
    return parsed === 'invalid' ? null : parsed;
  }

  private marginPrice(list: VersionList, slot: ViewSlot): number | null {
    const base = this.base();
    if (base == null || list.margin_percent == null) return null;
    return priceFromMargin(base, list.margin_percent, slot.factor, this.baseFactor());
  }

  private baseFactor(): number {
    return this.row().uoms[0]?.factor ?? 1;
  }
}

function same(a: number | null, b: number | null): boolean {
  if (a == null || b == null) return a === b;
  return Math.abs(a - b) <= EPSILON;
}

function delta(value: number | null, reference: number | null): { text: string; tone: string } | null {
  if (value == null || reference == null || reference <= 0) return null;
  const pct = ((value - reference) / reference) * 100;
  if (Math.abs(pct) < 0.05) return null;
  return { text: `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`, tone: pct > 0 ? 'up' : 'down' };
}
