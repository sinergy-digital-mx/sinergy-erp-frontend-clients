import { describe, expect, it } from 'vitest';
import { CreditableInvoiceDetail } from '../models/credit-note.model';
import { draftEffect, draftLineError, draftLineTotal, needsApproval } from './credit-note.util';

const product = (index: number, order_id: string, unit_price: number, tax_factor: number) => ({
  index, order_id, description: 'P' + index, unit: 'KG', quantity: 10, remaining_quantity: 10, unit_price, tax_factor,
});
const detail: CreditableInvoiceDetail = {
  id: 'f', folio: 'A-1', date: '', customer: 'C', currency: 'MXN', total: 2000, available: 2000,
  orders: [{ id: 'a', folio: 'OV-1', pending: 100 }, { id: 'b', folio: 'OV-2', pending: 0 }],
  concepts: [product(0, 'a', 30, 0), product(1, 'b', 50, 0.08)],
  returned: null, free_amount: 500, free_used: 0,
};

describe('nota de crédito', () => {
  it('suma impuestos de cada producto y separa por orden', () => {
    const draft = new Map([[0, { quantity: 5, price: null }], [1, { quantity: 2, price: null }]]);
    expect(draftEffect(detail, draft)).toEqual({ total: 258, applied: 100, inFavor: 158, notes: 2 });
  });

  it('corrige precio solo por la diferencia', () => {
    expect(draftLineTotal(detail.concepts[1], { quantity: 10, price: 45 })).toBe(54);
    expect(draftLineError(detail.concepts[1], { quantity: 1, price: 60 })).toContain('menor a 50.00');
    expect(draftLineError(detail.concepts[0], { quantity: 11, price: null })).toBe('Máximo 10 KG.');
  });

  it('pide autorización arriba del límite, nunca en devoluciones', () => {
    expect(needsApproval(detail, 500, false)).toBe(false);
    expect(needsApproval(detail, 500.01, false)).toBe(true);
    expect(needsApproval({ ...detail, free_used: 300 }, 250, false)).toBe(true);
    expect(needsApproval(detail, 5000, true)).toBe(false);
    expect(needsApproval({ ...detail, free_amount: null }, 5000, false)).toBe(false);
  });
});
