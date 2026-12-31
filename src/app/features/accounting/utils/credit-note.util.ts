import { CreditableInvoiceDetail, CreditableProduct } from '../models/credit-note.model';
import { roundMoney } from './receivables.util';

/** Lo que captura cobranza de un producto. */
export interface CreditNoteDraftLine {
  quantity: number;
  /** Precio correcto, sin impuestos. null = se acredita la cantidad completa. */
  price: number | null;
}

export type CreditNoteDraft = ReadonlyMap<number, CreditNoteDraftLine>;

/** Importe con impuestos de un producto; el definitivo lo calcula el servidor. */
export function draftLineTotal(product: CreditableProduct, line: CreditNoteDraftLine): number {
  // A medio capturar todavía no suma.
  if (Number.isNaN(line.quantity) || (line.price != null && Number.isNaN(line.price))) return 0;
  const unit = line.price == null ? product.unit_price : product.unit_price - line.price;
  const base = roundMoney(Math.max(0, unit) * line.quantity);
  return roundMoney(base + roundMoney(base * product.tax_factor));
}

/** Qué le falta al renglón, o vacío si está bien. */
export function draftLineError(product: CreditableProduct, line: CreditNoteDraftLine): string {
  if (!(line.quantity > 0)) return 'Indica la cantidad.';
  if (line.quantity > product.remaining_quantity + 0.0005) {
    return `Máximo ${Number(product.remaining_quantity.toFixed(3))} ${product.unit}.`;
  }
  if (line.price != null && !(line.price >= 0 && line.price < product.unit_price - 0.00005)) {
    return `Debe ser menor a ${product.unit_price.toFixed(2)}.`;
  }
  return '';
}

export interface CreditNoteEffect {
  total: number;
  /** Baja lo que debe. */
  applied: number;
  /** Ya lo había pagado: queda a su favor. */
  inFavor: number;
  /** Notas que salen: una por orden. */
  notes: number;
}

export function draftEffect(detail: CreditableInvoiceDetail, draft: CreditNoteDraft): CreditNoteEffect {
  const byOrder = new Map<string, number>();
  for (const [index, line] of draft) {
    const product = detail.concepts.find((item) => item.index === index);
    if (!product) continue;
    byOrder.set(product.order_id, roundMoney((byOrder.get(product.order_id) ?? 0) + draftLineTotal(product, line)));
  }
  let total = 0;
  let applied = 0;
  for (const [orderId, amount] of byOrder) {
    total += amount;
    applied += Math.min(amount, detail.orders.find((order) => order.id === orderId)?.pending ?? 0);
  }
  return { total: roundMoney(total), applied: roundMoney(applied), inFavor: roundMoney(total - applied), notes: byOrder.size };
}

/** El reclamo pasa del límite que cobranza timbra sola, contando los anteriores de la misma factura. */
export function needsApproval(detail: CreditableInvoiceDetail, total: number, fromReturn: boolean): boolean {
  return !fromReturn && detail.free_amount != null && detail.free_used + total > detail.free_amount + 0.009;
}
