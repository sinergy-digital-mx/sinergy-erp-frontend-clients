import type { AiPurchaseExpense, AiPurchaseUnit } from '../../../core/services/ai.service';
import { PurchaseDraftLine, checkPurchaseLine, isRelevantDifference, purchaseDraftTotals } from './purchase-ai-draft.util';

const line = (patch: Partial<PurchaseDraftLine> = {}): PurchaseDraftLine => ({
  ref: 'Hard Maple 4/4', code: null, quantity: 1000, unit: 'BF', unit_cost: 5, amount: 5000, iva_percentage: null, note: null,
  status: 'found', source: 'catalog', product: { id: 'p1', name: 'MAPLE', sku: null }, options: [], uom_id: null, ...patch,
});
const unit = (patch: Partial<AiPurchaseUnit> = {}): AiPurchaseUnit => ({
  product_id: 'p1', uom_id: 'pt', name: 'Pie Tabla', cost: null, currency: null, iva_percentage: null, ...patch,
});
const expense = (patch: Partial<AiPurchaseExpense>): AiPurchaseExpense => ({
  concept: 'Flete', amount: 100, currency: 'USD', include_in_invoice: false, ...patch,
});

describe('Renglón de la compra con IA', () => {
  it('reconoce la unidad de una factura en inglés', () => {
    const check = checkPurchaseLine(line(), [unit({ uom_id: 'pz', name: 'Pieza' }), unit()], 'USD', true);
    expect(check.unit?.uom_id).toBe('pt');
    expect(check.otherUnit).toBeNull();
    expect(check.amountMismatch).toBe(false);
  });

  it('pide confirmar si el producto no se maneja en esa unidad, hasta que el usuario elige', () => {
    const units = [unit({ uom_id: 'pz', name: 'Pieza' })];
    expect(checkPurchaseLine(line(), units, 'USD', true).otherUnit).toBe('BF');
    expect(checkPurchaseLine(line({ uom_id: 'pz' }), units, 'USD', true).otherUnit).toBeNull();
  });

  it('sin costo en el documento propone el último, solo si es la misma moneda', () => {
    const units = [unit({ cost: 4.5, currency: 'USD' })];
    expect(checkPurchaseLine(line({ unit_cost: null }), units, 'USD', true)).toEqual(expect.objectContaining({ cost: 4.5, costFromLast: true }));
    expect(checkPurchaseLine(line({ unit_cost: null }), units, 'MXN', false)).toEqual(expect.objectContaining({ cost: null, otherCurrency: 'USD' }));
  });

  it('avisa si cantidad por costo no da el importe, pero no por redondeo', () => {
    expect(checkPurchaseLine(line({ amount: 5400 }), [unit()], 'USD', true).amountMismatch).toBe(true);
    expect(checkPurchaseLine(line({ unit_cost: 5.33, amount: 5333.33 }), [unit()], 'USD', true).amountMismatch).toBe(false);
  });

  it('el IVA sale del documento, del último costo o es 0 si es del extranjero; si no, se pregunta', () => {
    expect(checkPurchaseLine(line({ iva_percentage: 16 }), [unit({ iva_percentage: 8 })], 'MXN', false).iva).toBe(16);
    expect(checkPurchaseLine(line(), [unit({ iva_percentage: 8 })], 'MXN', false).iva).toBe(8);
    expect(checkPurchaseLine(line(), [unit()], 'USD', false).iva).toBe(0);
    expect(checkPurchaseLine(line(), [unit()], 'MXN', false).iva).toBeNull();
  });
});

describe('Totales de la compra con IA', () => {
  const totals = (input: { iva?: number; expenses: AiPurchaseExpense[]; currency?: 'MXN' | 'USD'; rate?: number | null; documentTotal?: number | null }) => {
    const lines = [line({ iva_percentage: input.iva ?? 0 })];
    const currency = input.currency ?? 'USD';
    return purchaseDraftTotals({
      lines,
      checks: lines.map((item) => checkPurchaseLine(item, [unit()], currency, false)),
      expenses: input.expenses,
      currency,
      rate: input.rate ?? null,
      documentTotal: input.documentTotal ?? null,
    });
  };

  it('suma a la factura solo los gastos del proveedor y al costo final todos', () => {
    const result = totals({
      rate: 20,
      documentTotal: 5500,
      expenses: [expense({ amount: 500, include_in_invoice: true }), expense({ concept: 'DTA', amount: 2000, currency: 'MXN' })],
    });
    expect(result.invoice).toBe(5500);
    expect(result.difference).toBe(0);
    expect(result.final).toEqual({
      currency: 'MXN', merchandise: 100000, invoiceExtras: 10000, otherExtras: 2000, total: 112000, totalUsd: 5600,
    });
  });

  it('en dólares y sin tipo de cambio, el costo final queda en dólares', () => {
    expect(totals({ expenses: [expense({ amount: 500 })] }).final).toEqual({
      currency: 'USD', merchandise: 5000, invoiceExtras: 0, otherExtras: 500, total: 5500, totalUsd: null,
    });
  });

  it('sin tipo de cambio lo pide si un gasto viene en otra moneda', () => {
    expect(totals({ expenses: [expense({ currency: 'MXN' })] }).needsRate).toBe(true);
    expect(totals({ expenses: [expense({ currency: 'MXN', amount: null })] }).needsRate).toBe(false);
    expect(totals({ expenses: [expense({ currency: 'MXN', include_in_invoice: true })], documentTotal: 10 }).invoice).toBeNull();
  });

  it('distingue una diferencia real de un redondeo y del IVA del flete', () => {
    expect(isRelevantDifference(totals({ expenses: [], documentTotal: 5000.4 }).difference)).toBe(false);
    expect(isRelevantDifference(totals({ expenses: [], documentTotal: 5600 }).difference)).toBe(true);
    const freight = totals({ iva: 8, currency: 'MXN', documentTotal: 5400 + 1080, expenses: [expense({ amount: 1000, currency: 'MXN', include_in_invoice: true })] });
    expect(freight.difference).toBe(-80);
    expect(freight.differenceIsExpenseIva).toBe(true);
  });
});
