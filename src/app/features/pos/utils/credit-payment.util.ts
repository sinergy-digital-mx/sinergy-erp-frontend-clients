import { PosCreditOrder } from '../models/pos-credit-payment.model';

export type CreditCurrency = 'MXN' | 'USD';

export interface CreditDistribution {
  /** Abono por orden, en la moneda recibida. */
  amounts: Map<string, number>;
  applied: number;
  /** Recibido que no cupo en las órdenes marcadas. */
  leftover: number;
  /** Los importes escritos a mano pasan de lo recibido. */
  exceeds: boolean;
}

const cents = (value: number | null | undefined) => Math.round((Number(value) || 0) * 100);

export function creditPending(order: PosCreditOrder, currency: CreditCurrency): number {
  return currency === 'USD' ? order.pending_usd ?? 0 : order.pending_mxn;
}

/**
 * Reparte lo recibido entre las órdenes marcadas, la más vieja primero (así vienen ordenadas).
 * Los importes escritos a mano se respetan; sin `received`, el pago es la suma de esos importes.
 */
export function distributeCreditPayment(input: {
  orders: PosCreditOrder[];
  selected: ReadonlySet<string>;
  manual: ReadonlyMap<string, number>;
  received: number | null;
  currency: CreditCurrency;
}): CreditDistribution {
  const rows = input.orders.filter((order) => input.selected.has(order.id));
  const fixed = new Map<string, number>();
  for (const order of rows) {
    const manual = input.manual.get(order.id);
    if (manual != null) fixed.set(order.id, Math.min(cents(manual), cents(creditPending(order, input.currency))));
  }
  const fixedTotal = [...fixed.values()].reduce((sum, value) => sum + value, 0);
  const received = input.received == null ? fixedTotal : cents(input.received);
  let rest = Math.max(received - fixedTotal, 0);

  const amounts = new Map<string, number>();
  let applied = 0;
  for (const order of rows) {
    let amount = fixed.get(order.id);
    if (amount == null) {
      amount = Math.min(rest, cents(creditPending(order, input.currency)));
      rest -= amount;
    }
    if (amount > 0) amounts.set(order.id, amount / 100);
    applied += amount;
  }
  return { amounts, applied: applied / 100, leftover: rest / 100, exceeds: fixedTotal > received };
}

/** Saldo en pesos que queda en la orden después del abono. */
export function creditRemainingMxn(order: PosCreditOrder, amount: number, currency: CreditCurrency): number {
  if (currency === 'MXN') return Math.max(cents(order.pending_mxn) - cents(amount), 0) / 100;
  if (cents(amount) >= cents(order.pending_usd)) return 0;
  return Math.max(cents(order.pending_mxn) - cents(amount * (order.exchange_rate ?? 0)), 0) / 100;
}
