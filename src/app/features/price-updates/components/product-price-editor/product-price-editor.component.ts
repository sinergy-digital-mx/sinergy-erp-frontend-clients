import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { ProductHistory, ProductPriceChanges, ProductPriceRule, VersionList } from '../../models/price-list-version.model';
import { PriceListVersionService } from '../../services/price-list-version.service';
import {
  ViewRow,
  ViewSlot,
  costFromSource,
  editorValue,
  formatMoney,
  localShortDate,
  marginFromPrice,
  parseAmount,
  priceFromCost,
  productMargin,
  rowAutomaticBase,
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
  /** Todas las listas de la versión, para nombrar de cuál copia cada una. */
  readonly allLists = input<VersionList[]>([]);
  /** Listas editables que no se ven y también se recalculan con el base. */
  readonly hiddenLists = input(0);

  readonly versionId = input('');

  readonly save = output<ProductPriceChanges>();
  /** Traer el costo nuevo de Compras. */
  readonly pull = output<void>();
  readonly closed = output<void>();

  readonly baseText = signal('');
  readonly noteText = signal('');
  /** Presentación del costo: "caja" de 9.4 kg. */
  readonly unitText = signal('');
  readonly divisorText = signal('1');
  readonly presentationOpen = signal(false);
  /** Valor de la operación cuando el precio sale de otro producto. */
  readonly sourceText = signal('');
  /** Márgenes escritos: se guardan como margen propio del producto. */
  readonly marginChanges = signal<Record<string, number>>({});
  readonly priceTexts = signal<Record<string, string>>({});
  /** Margen que se está escribiendo (los demás se calculan del precio). */
  readonly marginEdit = signal<{ listId: string; text: string } | null>(null);
  /** Última unidad editada por lista: de ella sale el margen que se muestra. */
  private readonly lastSlot = signal<Record<string, string>>({});
  readonly error = signal<string | null>(null);

  readonly historyOpen = signal(false);
  readonly history = signal<ProductHistory | null>(null);
  readonly historyError = signal(false);

  /** Cuántos precios de las listas visibles son distintos a los vigentes, con lo que se está escribiendo. */
  readonly changedPrices = computed(() => {
    const slots = this.groups().flatMap((group) => group.slots).filter((slot) => this.priceOf(slot) != null);
    const changed = slots.filter((slot) => !same(this.priceOf(slot), this.previousOf(slot))).length;
    return { changed, total: slots.length };
  });

  /** Costos del historial listos para leer; se marca el que usa este borrador. */
  readonly costLog = computed(() =>
    (this.history()?.costs ?? []).map((log) => ({
      ...log,
      date: localShortDate(log.created_at),
      by: log.created_by_name || 'Carga del Excel',
      delta: delta(log.cost, log.previous_cost),
      inUse: log.version === this.row().purchaseEntry?.version,
    })),
  );

  /** Precios de cada lista publicada, en el orden de las listas visibles. */
  readonly priceLog = computed(() => {
    const uoms = this.row().uoms;
    return (this.history()?.prices ?? []).map((entry) => ({
      id: entry.id,
      name: entry.name,
      date: localShortDate(entry.published_at),
      prices: this.lists().flatMap((list) =>
        uoms.flatMap((uom) => {
          const found = entry.prices.find((item) => item.price_list_id === list.id && item.product_uom_id === uom.id);
          if (!found) return [];
          return [{ key: `${list.id}:${uom.id}`, label: uoms.length > 1 ? `${list.label} ${uom.name}` : list.label, text: this.money2(found.price) }];
        }),
      ),
    }));
  });

  readonly groups = computed<EditorList[]>(() => {
    const slots = this.row().slots;
    return this.lists().map((list) => ({
      list,
      slots: slots.filter((slot) => slot.listId === list.id && slot.uomId),
    }));
  });

  readonly source = computed(() => this.row().rule?.source ?? null);

  /** Regla con la presentación y los márgenes que se están escribiendo. */
  readonly rule = computed<ProductPriceRule | null>(() => {
    const saved = this.row().rule;
    const divisor = parseAmount(this.divisorText());
    const cost_divisor = typeof divisor === 'number' && divisor > 0 ? divisor : (saved?.cost_divisor ?? 1);
    const changes = this.marginChanges();
    if (!saved && cost_divisor === 1 && !Object.keys(changes).length && !this.unitText().trim()) return null;
    const plain: ProductPriceRule = {
      cost_unit: null,
      cost_divisor: 1,
      rounding: 'cost_unit',
      margins: {},
      mirrors: {},
      source: null,
    };
    return { ...(saved ?? plain), cost_divisor, margins: { ...saved?.margins, ...changes } };
  });

  readonly automaticBase = computed(() => rowAutomaticBase({ ...this.row(), rule: this.rule() }));

  /** Última compra llevada a la presentación del costo. */
  readonly lastPurchase = computed(() => {
    const cost = this.row().cost1;
    return cost == null ? null : Number((cost * (this.rule()?.cost_divisor ?? 1)).toFixed(4));
  });

  /** Unidad en la que se da el costo: la caja (propia o del producto de origen). */
  readonly costUnit = computed(() => {
    const own = this.presentationOpen() ? this.unitText().trim() || 'caja' : this.row().baseLabel;
    return (this.source() ? this.row().sourceCost?.unit || 'caja' : own).toLowerCase();
  });
  readonly baseUnit = computed(() => this.row().baseLabel.toLowerCase());
  readonly unitLabel = computed(() => plural(this.row().baseLabel));

  readonly sourceLabel = computed(() => {
    const operation = this.source()?.operation;
    if (operation === 'add') return 'Se suma al precio $';
    if (operation === 'multiply') return `${capital(plural(this.costUnit()))} por ${this.baseUnit()}`;
    return `${this.unitLabel()} por ${this.costUnit()}`;
  });

  readonly sourceEditedValue = computed(() => {
    const value = parseAmount(this.sourceText());
    return !!this.source() && typeof value === 'number' && !same(value, this.source()!.value);
  });

  /** Costo de una unidad base: 280 por caja ÷ 9.4 = 29.79 por kilo. */
  readonly unitCost = computed<number | null>(() => {
    const source = this.source();
    if (!source) {
      const base = this.base();
      return base == null ? null : base / (this.rule()?.cost_divisor ?? 1);
    }
    const origin = this.row().sourceCost?.cost;
    const value = parseAmount(this.sourceText());
    if (origin == null || typeof value !== 'number' || value <= 0) return this.row().average;
    return costFromSource(origin, source.operation, value);
  });

  readonly purchaseDiffers = computed(() => !same(this.base(), this.row().purchaseCost));

  /** Costo base que se usaría al guardar. */
  readonly base = computed<number | null>(() => {
    const parsed = parseAmount(this.baseText());
    if (parsed === 'invalid') return null;
    return parsed ?? this.automaticBase();
  });

  /** Cambió el costo o cuánto trae la presentación: se recalculan los precios. */
  readonly baseChanged = computed(
    () =>
      !same(this.base(), this.row().average) ||
      !same(this.rule()?.cost_divisor ?? 1, this.row().rule?.cost_divisor ?? 1),
  );
  readonly baseDelta = computed(() => delta(this.base(), this.row().previousAverage));

  private readonly api = inject(PriceListVersionService);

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
    this.noteText.set(row.note);
    this.unitText.set(row.rule?.cost_unit ?? '');
    this.divisorText.set(String(row.rule?.cost_divisor ?? 1));
    this.presentationOpen.set(!!row.rule?.cost_unit || (row.rule?.cost_divisor ?? 1) !== 1);
    this.sourceText.set(String(row.rule?.source?.value ?? ''));
  }

  /** Costos a dos decimales: en la ventana interesa leerlos, no la fracción. */
  money2(value: number | null): string {
    return value == null ? '—' : formatMoney(Math.round(value * 100) / 100);
  }

  money(value: number | null): string {
    return formatMoney(value);
  }

  setBase(raw: string): void {
    this.error.set(null);
    this.baseText.set(raw);
    if (parseAmount(raw) === 'invalid') return;
    this.recalculate();
  }

  toggleHistory(): void {
    this.historyOpen.update((open) => !open);
    if (!this.historyOpen()) return;
    this.revealHistory();
    if (this.history()) return;
    this.historyError.set(false);
    this.api.productHistory(this.versionId(), this.row().id).subscribe({
      next: (history) => {
        this.history.set(history);
        this.revealHistory();
      },
      error: () => this.historyError.set(true),
    });
  }

  /** El historial va debajo de los precios: se baja hasta él. */
  private revealHistory(): void {
    setTimeout(() => {
      const body = this.host.nativeElement.querySelector('.ppe__body');
      body?.scrollTo({ top: body.scrollHeight });
    });
  }

  entryDate(): string {
    return localShortDate(this.row().purchaseEntry?.updated_at);
  }

  setDivisor(raw: string): void {
    this.error.set(null);
    this.divisorText.set(raw);
    const parsed = parseAmount(raw);
    if (typeof parsed === 'number' && parsed > 0) this.recalculate();
  }

  setSource(raw: string): void {
    this.error.set(null);
    this.sourceText.set(raw);
  }

  /** Precios por margen con el costo escrito; si regresa al guardado, regresan también los precios guardados. */
  private recalculate(): void {
    if (this.source()) return;
    const saved = this.savedTexts();
    const next = { ...this.priceTexts() };
    for (const { list, slots } of this.groups()) {
      if (!list.editable || productMargin(this.rule(), list) == null) continue;
      for (const slot of slots) {
        next[slot.key] = this.baseChanged() ? editorValue(this.marginPrice(list, slot)) : saved[slot.key];
      }
    }
    this.priceTexts.set(next);
  }

  setPrice(slot: ViewSlot, raw: string): void {
    this.error.set(null);
    this.marginEdit.set(null);
    this.lastSlot.update((last) => ({ ...last, [slot.listId]: slot.key }));
    this.priceTexts.update((texts) => this.mirrored({ ...texts, [slot.key]: raw }, slot.listId));
    // Un precio puesto a mano descarta el margen que se acababa de escribir: manda lo último.
    const list = this.lists().find((item) => item.id === slot.listId);
    if (list && this.marginChanges()[list.id] != null && this.suggested(list, slot) != null) {
      this.marginChanges.update(({ [list.id]: _, ...rest }) => rest);
    }
  }

  /** Lista de la que copia el precio, si copia de alguna. */
  mirrorOf(list: VersionList): VersionList | null {
    const id = this.row().rule?.mirrors[list.id];
    return id ? (this.allLists().find((item) => item.id === id) ?? null) : null;
  }

  /** Lleva los precios de una lista a las que la copian. */
  private mirrored(texts: Record<string, string>, listId: string): Record<string, string> {
    const mirrors = this.row().rule?.mirrors ?? {};
    const slots = this.row().slots;
    for (const { list } of this.groups()) {
      if (!list.editable || mirrors[list.id] !== listId) continue;
      for (const slot of slots.filter((item) => item.listId === listId && item.uomId)) {
        texts[`${list.id}:${slot.uomId}`] = texts[slot.key];
      }
    }
    return texts;
  }

  /**
   * El margen escrito fija el precio de todas las unidades de la lista. En el kilo que sale de su caja y en la lista
   * que copia a otra solo cambia este precio: su margen propio sigue saliendo del origen.
   */
  setMargin(group: EditorList, raw: string): void {
    this.error.set(null);
    this.marginEdit.set({ listId: group.list.id, text: raw });
    const cost = this.marginCost();
    const margin = Number(raw.trim().replace(',', '.'));
    if (!raw.trim() || !Number.isFinite(margin) || margin < -100 || margin > 999.99 || cost == null) return;
    const linked = !!this.source();
    if (!linked && !this.mirrorOf(group.list)) {
      this.marginChanges.update((changes) => ({ ...changes, [group.list.id]: Math.round(margin * 100) / 100 }));
    }
    const next = { ...this.priceTexts() };
    for (const slot of group.slots) {
      const price = priceFromCost(cost, margin, linked ? null : this.rule(), slot.factor, this.baseFactor());
      next[slot.key] = editorValue(linked ? Math.round(price * 100) / 100 : price);
    }
    this.priceTexts.set(this.mirrored(next, group.list.id));
  }

  /** Costo sobre el que se lee y se aplica el margen: el de la presentación, o el de la unidad si sale de otro producto. */
  readonly marginCost = computed(() => (this.source() ? this.unitCost() : this.base()));

  /** Margen del precio escrito. Si el precio es el que da el margen guardado se muestra ese, sin el efecto del redondeo. */
  marginText(group: EditorList): string {
    const edit = this.marginEdit();
    if (edit?.listId === group.list.id) return edit.text;
    const last = this.lastSlot()[group.list.id];
    const slot =
      group.slots.find((item) => item.key === last && this.priceOf(item) != null) ??
      group.slots.find((item) => this.priceOf(item) != null);
    if (!slot) return '';
    if (same(this.marginPrice(group.list, slot), this.priceOf(slot))) return String(productMargin(this.rule(), group.list));
    const real = this.realMargin(slot);
    return real == null ? '' : String(real);
  }

  private realMargin(slot: ViewSlot): number | null {
    const [price, cost] = [this.priceOf(slot), this.marginCost()];
    if (price == null || cost == null || cost <= 0) return null;
    return marginFromPrice(price, cost, this.source() ? 1 : (this.rule()?.cost_divisor ?? 1), slot.factor, this.baseFactor());
  }

  dependentsText(): string {
    return this.row()
      .dependents.map((item) => `${item.name} (${item.code})`)
      .join(', ');
  }

  marginTitle(list: VersionList): string {
    const source = this.source();
    if (source) return `El precio sale de ${source.name}; aquí puedes ajustar solo el de este producto`;
    const mirror = this.mirrorOf(list);
    if (mirror) return `Copia el precio de ${mirror.name}; aquí puedes ajustar solo esta lista`;
    const margin = productMargin(this.rule(), list);
    return margin == null ? 'Sin margen: escríbelo aquí para este producto' : `Margen de este producto: ${margin}%. Al cambiarlo se guarda para las siguientes semanas`;
  }

  /** Precio que da el margen de la lista, si es distinto al escrito. */
  suggested(list: VersionList, slot: ViewSlot): number | null {
    const price = this.marginPrice(list, slot);
    return price == null || same(price, this.priceOf(slot)) ? null : price;
  }

  priceDelta(slot: ViewSlot): { text: string; tone: string } | null {
    return delta(this.priceOf(slot), this.previousOf(slot));
  }

  /** Último precio en uso: el vigente al crear el borrador o el del catálogo. */
  previousOf(slot: ViewSlot): number | null {
    return slot.previous ?? slot.current;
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
    if (!Object.keys(changes).length) this.closed.emit();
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

    const divisor = parseAmount(this.divisorText());
    if (typeof divisor !== 'number' || divisor <= 0) {
      return this.fail(`Escribe cuánto trae la presentación (${row.baseLabel}).`);
    }
    const sourceValue = parseAmount(this.sourceText());
    if (this.source() && (typeof sourceValue !== 'number' || sourceValue <= 0)) {
      return this.fail('Escribe un número mayor a cero en la operación.');
    }
    const sourceChanged = !!this.source() && sourceValue !== this.source()?.value;

    const prices: NonNullable<ProductPriceChanges['prices']> = [];
    for (const { list, slots } of this.groups()) {
      if (!list.editable) continue;
      const copies = !!row.rule?.mirrors[list.id];
      for (const slot of slots) {
        const price = parseAmount(this.priceTexts()[slot.key] ?? '');
        // Lo que quedaría sin mandar este precio: el del margen si cambió el base, o el guardado.
        const calculated = this.baseChanged() ? this.marginPrice(list, slot) : null;
        const expected = calculated ?? slot.price;
        if (price === 'invalid' || (price == null && expected != null)) {
          return this.fail(`Escribe un precio válido en ${list.name} (${slot.uomName}).`);
        }
        const edited = !same(price, slot.price);
        // Con otra operación el servidor recalcula; solo se manda lo que se escribió a mano.
        const send = sourceChanged ? edited : !same(price, expected) || (copies && (edited || this.sourceEdited(list, slot)));
        if (price != null && send) {
          prices.push({ price_list_id: list.id, product_uom_id: slot.uomId as string, price });
        }
      }
    }

    const changes: ProductPriceChanges = {};
    if (prices.length) changes.prices = prices;
    const cleared = base == null && row.averageManual;
    if (!this.source() && (cleared || (base != null && !same(base, row.average)))) changes.average_cost = base;
    if (this.noteText().trim() !== row.note) changes.note = this.noteText().trim() || null;
    if (this.unitText().trim() !== (row.rule?.cost_unit ?? '')) changes.cost_unit = this.unitText().trim() || null;
    if (!same(divisor, row.rule?.cost_divisor ?? 1)) changes.cost_divisor = divisor;
    if (sourceChanged) changes.source_value = sourceValue as number;
    const margins = Object.entries(this.marginChanges())
      .filter(([listId, margin]) => margin !== row.rule?.margins[listId])
      .map(([price_list_id, margin_percent]) => ({ price_list_id, margin_percent }));
    if (margins.length) changes.margins = margins;
    return changes;
  }

  /** La lista de la que copia cambió de precio en esta edición. */
  private sourceEdited(list: VersionList, slot: ViewSlot): boolean {
    const key = `${this.row().rule?.mirrors[list.id]}:${slot.uomId}`;
    const origin = this.row().slots.find((item) => item.key === key);
    return !!origin && !same(this.priceOf(origin), origin.price);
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
    const margin = productMargin(this.rule(), list);
    if (base == null || margin == null || this.source()) return null;
    return priceFromCost(base, margin, this.rule(), slot.factor, this.baseFactor());
  }

  private baseFactor(): number {
    return this.row().uoms[0]?.factor ?? 1;
  }
}

function plural(word: string): string {
  if (!word || word.endsWith('s')) return word;
  return word + (/[aeiouáéíóú]$/i.test(word) ? 's' : 'es');
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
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
