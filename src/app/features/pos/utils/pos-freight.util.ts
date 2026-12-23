import { POSCartItem } from '../models/pos.model';

/** Desde `pieces` piezas, cada pieza paga `price` (IVA incluido). */
export interface FreightTier {
  pieces: number;
  price: number;
}

export interface PosFreightList {
  id: string;
  name: string;
  tiers: FreightTier[];
  product_ids: string[];
}

/** Flete del punto de venta (`GET tenant/freight-lists/pos`). Sin submódulo o sin listas: service null. */
export interface PosFreightConfig {
  service: {
    product_id: string;
    product_uom_id: string;
    uom_id: string;
    uom_name: string;
    name: string;
    sku: string;
  } | null;
  lists: PosFreightList[];
}

export const EMPTY_FREIGHT_CONFIG: PosFreightConfig = { service: null, lists: [] };
export const FREIGHT_SERVICE_SKU = 'FLETE';

/** Renglón del flete en un documento guardado (el producto con flete también trae freight_list_id). */
export function isFreightServiceLine(line: {
  freight_list_id?: string | null;
  product_sku?: string | null;
}): boolean {
  return !!line.freight_list_id && String(line.product_sku ?? '').toUpperCase() === FREIGHT_SERVICE_SKU;
}

/** Flete por pieza con IVA. Con más piezas que el último escalón se cobra el último. */
export function freightPriceFor(tiers: FreightTier[], pieces: number): number {
  const sorted = [...tiers].sort((a, b) => a.pieces - b.pieces);
  const match = sorted.filter((tier) => tier.pieces <= pieces).pop() ?? sorted[0];
  return Number(match?.price ?? 0);
}

/** Piezas de la línea: por tamaño, cantidad ÷ tamaño. Una fracción viaja como pieza completa. */
export function freightPieces(item: Pick<POSCartItem, 'quantity' | 'measure'>): number {
  const pieces = item.measure ? item.quantity / item.measure : item.quantity;
  return Math.ceil(Math.round(pieces * 1000) / 1000);
}

/** Precio sin IVA a 4 decimales, que es lo que guarda la venta. */
export function freightNetPrice(gross: number, ivaPercent: number): number {
  return Math.round((gross / (1 + (Number(ivaPercent) || 0) / 100)) * 10000) / 10000;
}

/**
 * Vuelve a armar los renglones de flete: uno por lista, al final del carrito, sumando las piezas de
 * todos los productos que la usan. Si las piezas no cambian se respeta el precio que ya tenía el
 * renglón (p. ej. un folio con el flete pactado antes de cambiar la lista).
 */
export function withFreightLines(items: POSCartItem[], config: PosFreightConfig): POSCartItem[] {
  const goods = items.filter((item) => !item.is_freight);
  const previous = new Map(
    items.filter((item) => item.is_freight).map((item) => [item.freight_list_id ?? '', item]),
  );
  const pieces = new Map<string, number>();
  const iva = new Map<string, number>();
  for (const item of goods) {
    if (!item.freight_list_id) continue;
    pieces.set(item.freight_list_id, (pieces.get(item.freight_list_id) ?? 0) + freightPieces(item));
    iva.set(item.freight_list_id, Number(item.iva_percentage) || 0);
  }
  const lines: POSCartItem[] = [];
  for (const [listId, count] of pieces) {
    const before = previous.get(listId);
    const list = config.lists.find((candidate) => candidate.id === listId);
    const keepsPrice = before?.freight_gross != null && (before.quantity === count || !list);
    const gross = keepsPrice ? before.freight_gross! : list ? freightPriceFor(list.tiers, count) : 0;
    const service = config.service;
    if (gross <= 0 || (!before && !service)) continue;
    const ivaPercent = iva.get(listId) ?? 0;
    const unitPrice = freightNetPrice(gross, ivaPercent);
    lines.push({
      product_id: before?.product_id ?? service!.product_id,
      product_name: before?.product_name ?? service!.name,
      product_sku: before?.product_sku ?? service!.sku,
      product_uom_id: before?.product_uom_id ?? service!.product_uom_id,
      uom_id: before?.uom_id ?? service!.uom_id,
      uom_name: before?.uom_name ?? service!.uom_name,
      quantity: count,
      measure: null,
      unit_price: unitPrice,
      suggested_unit_price: unitPrice,
      iva_percentage: ivaPercent,
      ieps_percentage: 0,
      subtotal: 0,
      line_gross_subtotal: 0,
      line_discount_amount: 0,
      iva_amount: 0,
      ieps_amount: 0,
      line_total: 0,
      freight_list_id: listId,
      freight_gross: gross,
      is_freight: true,
    });
  }
  return [...goods, ...lines];
}

/** ¿Hay productos con flete activado cuyo renglón no se pudo armar? (listas sin cargar) */
export function hasUnpricedFreight(items: POSCartItem[]): boolean {
  const priced = new Set(items.filter((item) => item.is_freight).map((item) => item.freight_list_id));
  return items.some((item) => !item.is_freight && !!item.freight_list_id && !priced.has(item.freight_list_id));
}
