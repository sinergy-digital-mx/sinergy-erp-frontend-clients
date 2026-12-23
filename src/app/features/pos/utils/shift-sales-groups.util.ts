import { PosDailyShiftDetail, PosLedgerEntry, PosLedgerOutflow, parsePosMoney } from '../models/pos-daily-shift.model';

export interface ShiftSalesGroup {
  /** Parcial que recogió estas ventas; null = lo que sigue en caja. */
  number: number | null;
  entries: PosLedgerEntry[];
  outflows: PosLedgerOutflow[];
  partial: { mxn: number; usd: number; at?: string } | null;
  /** Efectivo en caja, sin fondo, al terminar este grupo. */
  balance: { mxn: number; usd: number };
}

const round = (value: number) => Math.round(value * 100) / 100;

/** Agrupa las ventas del corte por parcial y lleva el saldo de efectivo (sin fondo). */
export function buildShiftSalesGroups(shift: PosDailyShiftDetail): ShiftSalesGroup[] {
  let mxn = 0;
  let usd = 0;
  return (shift.segments ?? []).map((segment) => {
    const found = segment.partial_number == null
      ? undefined
      : shift.partial_shifts?.find((item) => Number(item.partial_number) === segment.partial_number);
    const partial = found
      ? {
          mxn: parsePosMoney(found.total_mxn ?? found.removed_total_mxn),
          usd: parsePosMoney(found.total_usd ?? found.removed_total_usd),
          at: found.created_at,
        }
      : null;
    const out = (currency: 'MXN' | 'USD') =>
      segment.outflows.filter((item) => item.currency === currency).reduce((sum, item) => sum + parsePosMoney(item.amount), 0);
    mxn = round(mxn + segment.entries.reduce((sum, item) => sum + parsePosMoney(item.cash_mxn), 0) - out('MXN') - (partial?.mxn ?? 0));
    usd = round(usd + segment.entries.reduce((sum, item) => sum + parsePosMoney(item.cash_usd), 0) - out('USD') - (partial?.usd ?? 0));
    return { number: segment.partial_number, entries: segment.entries, outflows: segment.outflows, partial, balance: { mxn, usd } };
  });
}

/** Cobros del corte (ventas y anticipos). */
export function shiftSalesCount(shift: PosDailyShiftDetail | null | undefined): number {
  return (shift?.segments ?? []).reduce((sum, segment) => sum + segment.entries.length, 0);
}

/** Busca por folio, cliente o forma de pago; sin texto regresa todo. */
export function filterShiftSales(groups: ShiftSalesGroup[], query: string): ShiftSalesGroup[] {
  const text = normalize(query);
  if (!text) return groups;
  return groups
    .map((group) => ({
      ...group,
      entries: group.entries.filter((entry) => normalize(`${entry.folio} ${entry.customer_name} ${entry.method_label}`).includes(text)),
      outflows: [],
      partial: null,
    }))
    .filter((group) => group.entries.length);
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
