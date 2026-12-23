import { DeliveryStop, StopDeliveryReason, StopDeliveryStatus } from '../models/delivery.model';

/** Decisión del chofer sobre un producto de la orden. */
export interface DeliveryLineDraft {
  sales_order_detail_id: string;
  product_name: string;
  uom_name: string | null;
  ordered: number;
  delivered: number;
  reason: StopDeliveryReason | null;
  notes: string;
}

export const roundQty = (value: number) => Math.round(value * 1000) / 1000;

export const returnedOf = (line: Pick<DeliveryLineDraft, 'ordered' | 'delivered'>) =>
  roundQty(line.ordered - line.delivered);

/** Resultado de un producto según lo que se entregó. */
export function lineStatus(line: Pick<DeliveryLineDraft, 'ordered' | 'delivered'>): StopDeliveryStatus {
  if (returnedOf(line) <= 0) return 'delivered';
  return line.delivered > 0 ? 'partial' : 'not_delivered';
}

/** Resultado de la orden: sale de sus productos, no se pregunta aparte. */
export function orderStatus(lines: Pick<DeliveryLineDraft, 'ordered' | 'delivered'>[]): StopDeliveryStatus {
  if (lines.every((line) => lineStatus(line) === 'delivered')) return 'delivered';
  return lines.every((line) => lineStatus(line) === 'not_delivered') ? 'not_delivered' : 'partial';
}

/** Todo empieza en «Completo»; si ya se había reportado, lo que se reportó. */
export function draftLines(stop: DeliveryStop): DeliveryLineDraft[] {
  return stop.lines.map((line) => ({
    sales_order_detail_id: line.sales_order_detail_id,
    product_name: line.product_name,
    uom_name: line.uom_name,
    ordered: line.ordered_quantity,
    delivered: line.reported_delivered_quantity ?? line.ordered_quantity,
    reason: line.reported_reason ?? ((line.reported_returned_quantity ?? 0) > 0 ? stop.delivery_reason : null),
    notes: line.reported_notes ?? '',
  }));
}

export interface ReturningProduct {
  key: string;
  name: string;
  uom: string | null;
  good: number;
  damaged: number;
}

/** Lo que debe venir de regreso en la unidad, sumado por producto («No venía» no cuenta). */
export function returningProducts(stops: DeliveryStop[]): ReturningProduct[] {
  const totals = new Map<string, ReturningProduct>();
  for (const stop of stops) {
    if (!stop.delivery_status) continue;
    for (const line of stop.lines) {
      const returned = line.reported_returned_quantity ?? 0;
      const reason = line.reported_reason ?? stop.delivery_reason;
      if (returned <= 0 || reason === 'missing') continue;
      const key = `${line.product_id}|${line.uom_name ?? ''}`;
      const row = totals.get(key) ?? { key, name: line.product_name, uom: line.uom_name, good: 0, damaged: 0 };
      if (reason === 'damaged') row.damaged = roundQty(row.damaged + returned);
      else row.good = roundQty(row.good + returned);
      totals.set(key, row);
    }
  }
  return [...totals.values()];
}

/** Ruta en Google Maps hasta la entrega (o búsqueda por dirección si no tiene GPS). */
export function stopMapUrl(stop: Pick<DeliveryStop, 'latitude' | 'longitude' | 'address_summary'>): string | null {
  if (stop.latitude != null && stop.longitude != null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${stop.latitude},${stop.longitude}`;
  }
  return stop.address_summary
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.address_summary)}`
    : null;
}

/** La orden ya está arriba de la unidad (antes de eso no se puede entregar). */
export const isLoadedOrder = (status: string | null | undefined) =>
  status === 'En camión' || status === 'En Camino';
