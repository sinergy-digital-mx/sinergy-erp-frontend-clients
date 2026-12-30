/** Cálculos de la hoja de una versión. Mismas fórmulas que el backend (price-update.util.ts y price-rule.util.ts). */

import { ProductPriceRule, PurchaseEntry, PurchaseRef, VersionList, VersionPrice, VersionRow, VersionUom } from '../models/price-list-version.model';

export interface ViewSlot {
  key: string;
  listId: string;
  uomId: string | null;
  uomName: string;
  uomTitle: string;
  factor: number;
  price: number | null;
  previous: number | null;
  calculated: number | null;
  /** El precio no coincide con el margen (capturado a mano). */
  manual: boolean;
  /** Distinto al precio vigente. */
  changed: boolean;
  direction: 'up' | 'down' | null;
  editable: boolean;
  text: string;
  previousText: string;
  /** Precio actual del catálogo (cuando la versión aún no trae precio para esta celda). */
  current: number | null;
  currentText: string;
  groupStart: boolean;
}

/** Celda de una lista en la hoja: sus unidades apiladas (solo las que existen). */
export interface ViewGroup {
  listId: string;
  editable: boolean;
  changed: boolean;
  slots: ViewSlot[];
}

export interface ViewRow {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  baseLabel: string;
  uoms: VersionUom[];
  prices: VersionPrice[];
  currentPrices: { price_list_id: string; product_uom_id: string; price: number }[];
  cost1: number | null;
  cost2: number | null;
  average: number | null;
  averageManual: boolean;
  note: string;
  /** Costo de Compras en esta versión y cuándo lo capturó. */
  purchaseCost: number | null;
  purchaseCostAt: string;
  /** Versión del costo de Compras en uso: v3, de cuándo, de quién y su nota. */
  purchaseEntry: PurchaseEntry | null;
  purchaseNote: string;
  /** Costo más nuevo de Compras que el borrador aún no trae. */
  pending: { productId: string; text: string; at: string } | null;
  /** Costo del producto del que sale este: 280 por caja. */
  sourceCost: { cost: number | null; unit: string } | null;
  /** Lo que dio Compras tal cual: 280 por caja, también en el renglón del kilo. */
  purchaseText: string;
  purchaseUnit: string;
  /** "÷ 9.4", bajo el costo base del kilo. */
  sourceText: string;
  rule: ProductPriceRule | null;
  dependents: Array<{ id: string; name: string; code: string }>;
  /** Unidad en la que se captura el costo base: "caja" o la unidad base. */
  costUnit: string;
  previousAverage: number | null;
  changePct: number | null;
  cost1Text: string;
  cost2Text: string;
  averageText: string;
  previousAverageText: string;
  changeText: string;
  changeTone: 'up' | 'down' | 'flat' | 'none';
  /** Última compra contra la anterior: al alza, a la baja o igual. */
  trendTone: 'up' | 'down' | 'flat' | 'none';
  trendText: string;
  trendLabel: string;
  purchase1Title: string;
  purchase2Title: string;
  hasChanges: boolean;
  slots: ViewSlot[];
  groups: ViewGroup[];
}

const money = new Intl.NumberFormat('es-MX', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Costo base sin captura: el de la versión vigente o, si no hay, la última compra (igual que el backend). */
export function automaticBaseCost(
  previousBase: number | null,
  lastCost: number | null,
  priorCost: number | null,
): number | null {
  return previousBase ?? lastCost ?? priorCost;
}

/** Última compra contra la anterior. */
export function costTrend(
  last: number | null,
  prior: number | null,
): Pick<ViewRow, 'trendTone' | 'trendText' | 'trendLabel'> {
  if (last == null) return { trendTone: 'none', trendText: '', trendLabel: 'Sin compras recibidas' };
  if (prior == null || prior <= 0) return { trendTone: 'none', trendText: '', trendLabel: 'Sin compra anterior' };
  if (Math.abs(last - prior) <= 0.0001) return { trendTone: 'flat', trendText: '', trendLabel: 'Sin cambio' };
  const up = last > prior;
  const text = `${up ? '▲ +' : '▼ '}${(((last - prior) / prior) * 100).toFixed(1)}%`;
  return { trendTone: up ? 'up' : 'down', trendText: text, trendLabel: `${text} · ${up ? 'Al alza' : 'A la baja'}` };
}

/** Redondeo de mostrador: de 5 en 5 desde $100, a peso desde $10 y a 50 centavos abajo de eso. */
export function commercialRound(value: number): number {
  const step = value >= 100 ? 5 : value >= 10 ? 1 : 0.5;
  // Quita el ruido binario (202.49999999999997) antes de decidir hacia dónde redondear.
  return round4(Math.round(Number((value / step).toFixed(6))) * step);
}

/** Presentación del costo y redondeo de un producto. */
export type CostRule = Pick<ProductPriceRule, 'cost_divisor' | 'rounding'>;

/** Precio de una unidad a partir del costo de la presentación (caja) y el margen. */
export function priceFromCost(
  cost: number,
  marginPercent: number,
  rule: CostRule | null,
  uomFactor = 1,
  baseFactor = 1,
): number {
  const factor = (uomFactor > 0 ? uomFactor : 1) / (baseFactor > 0 ? baseFactor : 1);
  const divisor = rule && rule.cost_divisor > 0 ? rule.cost_divisor : 1;
  const presentation = cost * (1 + marginPercent / 100);
  if (rule?.rounding === 'cost_unit') return round4((commercialRound(presentation) / divisor) * factor);
  const price = (presentation / divisor) * factor;
  return rule?.rounding === 'unit' ? commercialRound(price) : round4(price);
}

/** Margen real de un precio sobre el costo de la presentación: la inversa de `priceFromCost`, sin redondeo. */
export function marginFromPrice(
  price: number,
  cost: number,
  divisor = 1,
  uomFactor = 1,
  baseFactor = 1,
): number | null {
  const unit = priceFromCost(cost, 0, { cost_divisor: divisor, rounding: 'none' }, uomFactor, baseFactor);
  return unit > 0 ? Number((((price - unit) / unit) * 100).toFixed(1)) : null;
}

/** Margen de un producto en una lista: el propio (o el de la lista que copia) y, si no hay, el de la lista. */
export function productMargin(rule: ProductPriceRule | null, list: VersionList): number | null {
  const mirrored = rule?.mirrors[list.id];
  if (mirrored) return rule?.margins[mirrored] ?? null;
  return rule?.margins[list.id] ?? list.margin_percent;
}

/** Costo base sin ajuste: el de Compras y, si no hay, el vigente o la última orden (por unidad base). */
export function rowAutomaticBase(row: ViewRow, lastCost: number | null = row.cost1): number | null {
  const divisor = row.rule?.cost_divisor ?? 1;
  const scale = (value: number | null) => (value == null ? null : round4(value * divisor));
  return row.purchaseCost ?? automaticBaseCost(row.previousAverage, scale(lastCost), scale(row.cost2));
}

export function formatMoney(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return money.format(value);
}

export function editorValue(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '';
  return String(round4(value));
}

export function parseAmount(raw: string): number | null | 'invalid' {
  const text = raw.trim().replace(/\s/g, '').replace(/^\$/, '');
  if (!text) return null;
  const normalized = text.includes('.') ? text.replace(/,/g, '') : text.replace(',', '.');
  // Como en Excel: "485/24" es el precio de la caja entre sus piezas.
  const division = /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(normalized);
  if (division) return Number(division[2]) > 0 ? round4(Number(division[1]) / Number(division[2])) : 'invalid';
  if (!/^\d+(\.\d+)?$/.test(normalized)) return 'invalid';
  return round4(Number(normalized));
}

/** Fecha corta "Aug 3 26" desde "2026-08-03" o un timestamp. */
export function shortDate(value: string | null | undefined): string {
  if (!value) return '';
  const text = String(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!match) return text;
  const [, y, m, d] = match;
  return `${MONTHS[Number(m) - 1]} ${Number(d)} ${y.slice(-2)}`;
}

/** "Dec 22 26" en la hora de quien lo ve (los timestamps llegan en UTC). */
export function localShortDate(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${MONTHS[date.getMonth()]} ${date.getDate()} ${String(date.getFullYear()).slice(-2)}`;
}

/** Costo de un producto que sale de otro. El recargo fijo (+6) es de precio, no de costo. */
export function costFromSource(cost: number, operation: 'divide' | 'multiply' | 'add', value: number): number {
  if (operation === 'divide') return value > 0 ? round4(cost / value) : round4(cost);
  return operation === 'multiply' ? round4(cost * value) : round4(cost);
}

/** "6:00 am" de una hora HH:mm. */
export function timeText(time: string): string {
  const [hour, minute] = time.split(':');
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? 'am' : 'pm'}`;
}

/** "Dec 30 26, 6:00 am" de `AAAA-MM-DDTHH:mm`. */
export function stampText(stamp: string): string {
  const [date, time] = stamp.split('T');
  return time ? `${shortDate(date)}, ${timeText(time)}` : shortDate(date);
}

export function validityText(from: string | null, to: string | null, time: string | null = null): string {
  const start = from && stampText(time ? `${from}T${time}` : from);
  if (start && to) return `${start} – ${shortDate(to)}`;
  if (start) return `Desde ${start}`;
  return 'Sin vigencia';
}

export function toView(row: VersionRow, lists: VersionList[]): ViewRow {
  const view: ViewRow = {
    id: row.id,
    code: row.code,
    name: row.name,
    isActive: row.is_active,
    baseLabel: row.uoms[0] ? row.uoms[0].name : 'Sin unidad',
    uoms: row.uoms,
    prices: row.prices,
    currentPrices: row.current_prices ?? [],
    cost1: row.cost_1,
    cost2: row.cost_2,
    average: row.average_cost,
    averageManual: row.average_is_manual,
    note: row.note ?? '',
    purchaseCost: row.purchase_cost?.cost ?? null,
    purchaseCostAt: localShortDate(row.purchase_entry?.updated_at ?? row.purchase_cost?.updated_at),
    purchaseEntry: row.purchase_entry ?? null,
    purchaseNote: row.purchase_entry?.note ?? '',
    pending: row.pending_cost
      ? {
          productId: row.pending_cost.product_id,
          text: formatMoney(row.pending_cost.cost),
          at: localShortDate(row.pending_cost.updated_at),
        }
      : null,
    sourceCost: row.source_cost ?? null,
    purchaseText: formatMoney(row.source_cost ? row.source_cost.purchase_cost : (row.purchase_cost?.cost ?? null)),
    purchaseUnit: (row.source_cost?.unit || row.rule?.cost_unit || row.uoms[0]?.name || '').toLowerCase(),
    sourceText: sourceText(row),
    rule: row.rule ?? null,
    dependents: row.dependents ?? [],
    costUnit: row.rule?.cost_unit || (row.uoms[0]?.name ?? 'unidad'),
    previousAverage: row.previous_average_cost,
    changePct: row.cost_change_pct,
    cost1Text: '',
    cost2Text: '',
    averageText: '',
    previousAverageText: '',
    changeText: '',
    changeTone: 'none',
    trendTone: 'none',
    trendText: '',
    trendLabel: '',
    purchase1Title: purchaseTitle(row.purchase_1, 'Última compra recibida, en unidad base'),
    purchase2Title: purchaseTitle(row.purchase_2, 'Compra anterior, en unidad base'),
    hasChanges: false,
    slots: [],
    groups: [],
  };
  return refreshView(view, lists);
}

/** Recalcula textos y celdas. `lists` = listas visibles, en orden. */
export function refreshView(row: ViewRow, lists: VersionList[]): ViewRow {
  const baseFactor = row.uoms[0]?.factor ?? 1;
  const slots: ViewSlot[] = [];
  for (const list of lists) {
    // El que sale de otro producto no se calcula por margen.
    const margin = row.rule?.source ? null : productMargin(row.rule, list);
    for (let index = 0; index < 2; index += 1) {
      const uom = row.uoms[index] ?? null;
      const saved = uom
        ? row.prices.find((price) => price.price_list_id === list.id && price.product_uom_id === uom.id)
        : undefined;
      const calculated =
        uom && row.average != null && margin != null
          ? priceFromCost(row.average, margin, row.rule, uom.factor, baseFactor)
          : null;
      const price = saved ? saved.price : null;
      const previous = saved ? saved.previous_price : null;
      const currentEntry = uom
        ? row.currentPrices.find((item) => item.price_list_id === list.id && item.product_uom_id === uom.id)
        : undefined;
      const current = price == null && currentEntry ? currentEntry.price : null;
      const manual = price != null && calculated != null && Math.abs(price - calculated) > 0.0001;
      const changed = price != null && (previous == null || Math.abs(price - previous) > 0.0001);
      const direction =
        changed && previous != null && price != null ? (price > previous ? 'up' : 'down') : null;
      slots.push({
        key: uom ? `${list.id}:${uom.id}` : `${list.id}:empty:${index}`,
        listId: list.id,
        uomId: uom?.id ?? null,
        uomName: uom?.name ?? '',
        uomTitle: uom ? `${uom.name}${uom.factor !== 1 ? ` × ${uom.factor}` : ''}` : '',
        factor: uom?.factor ?? 1,
        price,
        previous,
        calculated,
        manual,
        changed,
        direction,
        editable: list.editable,
        text: formatMoney(price),
        previousText: previous == null ? 'Nuevo' : formatMoney(previous),
        current,
        currentText: current == null ? '' : formatMoney(current),
        groupStart: index === 0,
      });
    }
  }

  const pct =
    row.average != null && row.previousAverage != null && row.previousAverage > 0
      ? Number((((row.average - row.previousAverage) / row.previousAverage) * 100).toFixed(1))
      : null;
  let changeTone: ViewRow['changeTone'] = 'none';
  let changeText = '—';
  if (pct != null) {
    changeTone = Math.abs(pct) < 0.05 ? 'flat' : pct > 0 ? 'up' : 'down';
    changeText = changeTone === 'flat' ? '0%' : `${pct > 0 ? '+' : ''}${pct}%`;
  }

  return {
    ...row,
    ...costTrend(row.cost1, row.cost2),
    changePct: pct,
    cost1Text: formatMoney(row.cost1),
    cost2Text: formatMoney(row.cost2),
    averageText: formatMoney(row.average),
    previousAverageText: formatMoney(row.previousAverage),
    changeText,
    changeTone,
    hasChanges: row.prices.some(
      (price) => price.previous_price == null || Math.abs(price.price - price.previous_price) > 0.0001,
    ),
    slots,
    groups: lists.map((list) => {
      const own = slots.filter((slot) => slot.listId === list.id && slot.uomId);
      return { listId: list.id, editable: list.editable, changed: own.some((slot) => slot.changed), slots: own };
    }),
  };
}

/** Recalcula en pantalla las listas editables con margen (optimista, igual que el backend). */
export function applyMarginPrices(row: ViewRow, editableLists: VersionList[]): ViewRow {
  if (row.average == null || row.uoms.length === 0 || row.rule?.source) return row;
  const baseFactor = row.uoms[0]?.factor ?? 1;
  const prices = [...row.prices];
  for (const list of editableLists) {
    const margin = productMargin(row.rule, list);
    if (margin == null) continue;
    for (const uom of row.uoms) {
      const price = priceFromCost(row.average, margin, row.rule, uom.factor, baseFactor);
      const index = prices.findIndex(
        (item) => item.price_list_id === list.id && item.product_uom_id === uom.id,
      );
      if (index >= 0) prices[index] = { ...prices[index], price };
      else prices.push({ price_list_id: list.id, product_uom_id: uom.id, price, previous_price: null });
    }
  }
  return { ...row, prices };
}

function sourceText(row: VersionRow): string {
  const source = row.rule?.source;
  if (!source || source.operation === 'add') return '';
  return `${source.operation === 'divide' ? '÷' : '×'} ${source.value}`;
}

function purchaseTitle(purchase: PurchaseRef | null, fallback: string): string {
  if (!purchase) return `${fallback} · sin compra`;
  return `${purchase.folio} · ${shortDate(purchase.purchased_at)}. ${fallback}`;
}

function round4(value: number): number {
  return Number((Number(value) || 0).toFixed(4));
}
