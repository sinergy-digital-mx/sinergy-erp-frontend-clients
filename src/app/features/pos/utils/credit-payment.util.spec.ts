import { PosCreditOrder } from '../models/pos-credit-payment.model';
import { creditRemainingMxn, distributeCreditPayment } from './credit-payment.util';

const order = (id: string, pending: number, usd: number | null = null) =>
  ({ id, folio: id, pending_mxn: pending, pending_usd: usd, exchange_rate: 20 }) as PosCreditOrder;
const orders = [order('A', 100, 5), order('B', 250.5, 12.53), order('C', 50, 2.5)];
const all = new Set(['A', 'B', 'C']);
const run = (received: number | null, selected = all, manual: [string, number][] = [], currency: 'MXN' | 'USD' = 'MXN') => {
  const result = distributeCreditPayment({ orders, selected, manual: new Map(manual), received, currency });
  return { ...result, amounts: Object.fromEntries(result.amounts) };
};

describe('distributeCreditPayment', () => {
  it('cubre primero la más vieja', () => {
    expect(run(200)).toEqual({ amounts: { A: 100, B: 100 }, applied: 200, leftover: 0, exceeds: false });
  });
  it('solo reparte entre las marcadas y dice lo que sobra', () => {
    expect(run(200, new Set(['A', 'C']))).toEqual({ amounts: { A: 100, C: 50 }, applied: 150, leftover: 50, exceeds: false });
  });
  it('respeta lo escrito a mano y reparte el resto', () => {
    expect(run(200, all, [['A', 10]]).amounts).toEqual({ A: 10, B: 190 });
  });
  it('sin recibido, el pago es la suma de lo escrito', () => {
    expect(run(null, all, [['A', 10], ['C', 5]])).toEqual({ amounts: { A: 10, C: 5 }, applied: 15, leftover: 0, exceeds: false });
    expect(run(null).applied).toBe(0);
  });
  it('avisa si lo escrito pasa de lo recibido y no deja pasar del saldo', () => {
    expect(run(5, all, [['A', 10]]).exceeds).toBe(true);
    expect(run(null, all, [['A', 999]]).amounts).toEqual({ A: 100 });
  });
  it('en dólares usa el saldo en dólares', () => {
    expect(run(10, all, [], 'USD').amounts).toEqual({ A: 5, B: 5 });
  });
});

describe('creditRemainingMxn', () => {
  it('en pesos resta; en dólares liquida al llegar al saldo', () => {
    expect(creditRemainingMxn(orders[1], 50.25, 'MXN')).toBe(200.25);
    expect(creditRemainingMxn(orders[1], 12.53, 'USD')).toBe(0);
    expect(creditRemainingMxn(orders[1], 10, 'USD')).toBe(50.5);
  });
});
