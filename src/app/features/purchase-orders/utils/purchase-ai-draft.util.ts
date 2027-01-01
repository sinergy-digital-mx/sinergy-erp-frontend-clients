import type { AiPurchaseExpense, AiPurchaseLine, AiPurchaseUnit } from '../../../core/services/ai.service';
import { findUomByText } from '../../../core/utils/uom-match.util';
import type { PaymentCurrency } from '../models/purchase-order.model';
import { RealCostPreview, previewPurchaseOrderRealCost } from './purchase-order-real-cost-preview.util';

/** Renglón del borrador; `uom_id` es la unidad que eligió el usuario. */
export interface PurchaseDraftLine extends AiPurchaseLine {
  uom_id: string | null;
}

/** Lo que resulta de cruzar el renglón con el catálogo y con el último costo del proveedor. */
export interface PurchaseLineCheck {
  units: AiPurchaseUnit[];
  unit: AiPurchaseUnit | null;
  /** El producto no se maneja en la unidad del documento: el usuario confirma cuál usar. */
  otherUnit: string | null;
  cost: number | null;
  /** El documento no trae costo: se propone el último del proveedor. */
  costFromLast: boolean;
  iva: number | null;
  total: number;
  /** Cantidad × costo no da el importe impreso. */
  amountMismatch: boolean;
  /** El proveedor tiene este producto registrado en otra moneda: la orden no se puede guardar así. */
  otherCurrency: PaymentCurrency | null;
}

export function checkPurchaseLine(
  line: PurchaseDraftLine,
  productUnits: readonly AiPurchaseUnit[],
  currency: PaymentCurrency | null,
  foreignVendor: boolean,
): PurchaseLineCheck {
  const units = line.product ? productUnits.filter((unit) => unit.product_id === line.product!.id) : [];
  const picked = units.find((unit) => unit.uom_id === line.uom_id);
  const matched = picked ?? findUomByText(units, line.unit);
  const unit = matched ?? units[0] ?? null;
  const asked = line.unit?.trim() || null;
  const sameCurrency = !!unit?.currency && unit.currency === currency;
  const last = sameCurrency ? unit!.cost : null;
  const cost = line.unit_cost ?? last;
  const quantity = Number(line.quantity) || 0;
  const total = quantity * (cost ?? 0);
  // El costo impreso viene redondeado: la diferencia crece con la cantidad.
  const tolerance = 0.02 + quantity * 0.00501;
  return {
    units,
    unit,
    otherUnit: unit && !matched && asked ? asked : null,
    cost,
    costFromLast: line.unit_cost == null && last != null,
    iva: line.iva_percentage ?? unit?.iva_percentage ?? (foreignVendor || currency === 'USD' ? 0 : null),
    total,
    amountMismatch: line.amount != null && cost != null && quantity > 0 && Math.abs(total - line.amount) > tolerance,
    otherCurrency: unit?.currency && currency && unit.currency !== currency ? unit.currency : null,
  };
}

export interface PurchaseFinalCost {
  /** Pesos si se puede; dólares si la orden es en dólares y no hay tipo de cambio. */
  currency: PaymentCurrency;
  merchandise: number | null;
  invoiceExtras: number | null;
  otherExtras: number | null;
  total: number | null;
  /** El mismo total en dólares, si hay tipo de cambio. */
  totalUsd: number | null;
}

export interface PurchaseDraftTotals {
  currency: PaymentCurrency;
  merchandise: number;
  iva: number;
  /** Gastos que cobra el proveedor en su factura; null si falta el tipo de cambio. */
  invoiceExtras: number | null;
  /** Lo que se le paga al proveedor: mercancía + IVA + sus gastos. */
  invoice: number | null;
  /** Calculado menos el total impreso; null si no se puede comparar. */
  difference: number | null;
  /** La diferencia es el IVA de los gastos, que se guardan sin IVA. */
  differenceIsExpenseIva: boolean;
  /** Costo final sin IVA, con las mismas cifras que la pestaña Costo real de la orden; null si falta el tipo de cambio. */
  final: PurchaseFinalCost;
  /** Lo que suben los gastos a cada producto, en %. */
  incrementPercentage: number;
  /** Hay un gasto en otra moneda y no hay tipo de cambio. */
  needsRate: boolean;
}

export function purchaseDraftTotals(input: {
  lines: readonly PurchaseDraftLine[];
  checks: readonly PurchaseLineCheck[];
  expenses: readonly AiPurchaseExpense[];
  currency: PaymentCurrency | null;
  rate: number | null;
  documentTotal: number | null;
}): PurchaseDraftTotals {
  const currency = input.currency ?? 'MXN';
  const expenses = input.expenses.filter((expense) => Number(expense.amount) > 0);
  const realCost = previewPurchaseOrderRealCost({
    payment_currency: currency,
    customs_exchange_rate: input.rate,
    lines: input.lines.map((line, index) => ({
      id: String(index),
      quantity: Number(line.quantity) || 0,
      vendor_unit_cost: input.checks[index]?.cost ?? 0,
      igi_percentage: 0,
    })),
    extras: expenses.map((expense) => ({
      amount: Number(expense.amount),
      currency: expense.currency,
      include_in_invoice: expense.include_in_invoice,
    })),
  });
  const merchandise = round(input.checks.reduce((sum, check) => sum + check.total, 0));
  const iva = round(input.checks.reduce((sum, check) => sum + (check.total * (check.iva ?? 0)) / 100, 0));
  const invoiceExtras = sumIn(currency, input.rate, expenses.filter((expense) => expense.include_in_invoice));
  const invoice = invoiceExtras == null ? null : round(merchandise + iva + invoiceExtras);
  const difference = invoice != null && input.documentTotal ? round(invoice - input.documentTotal) : null;
  return {
    currency,
    merchandise,
    iva,
    invoiceExtras,
    invoice,
    difference,
    differenceIsExpenseIva:
      difference != null && !!invoiceExtras && [0.08, 0.16].some((rate) => Math.abs(difference + invoiceExtras * rate) <= 1),
    final: finalCost(realCost, expenses, currency, input.rate),
    incrementPercentage: realCost.increment_percentage,
    needsRate: input.rate == null && expenses.some((expense) => expense.currency !== currency),
  };
}

function finalCost(
  preview: RealCostPreview,
  expenses: readonly AiPurchaseExpense[],
  orderCurrency: PaymentCurrency,
  rate: number | null,
): PurchaseFinalCost {
  const currency: PaymentCurrency = orderCurrency === 'USD' && !rate ? 'USD' : 'MXN';
  const usd = currency === 'USD';
  return {
    currency,
    merchandise: usd ? preview.merchandise_usd : preview.merchandise_mxn,
    invoiceExtras: sumIn(currency, rate, expenses.filter((expense) => expense.include_in_invoice)),
    otherExtras: sumIn(currency, rate, expenses.filter((expense) => !expense.include_in_invoice)),
    total: usd ? preview.total_usd : preview.total_mxn,
    totalUsd: orderCurrency === 'USD' && rate ? preview.total_usd : null,
  };
}

/** Diferencia que vale la pena revisar (no un redondeo). */
export function isRelevantDifference(difference: number | null): boolean {
  return difference != null && Math.abs(difference) > 1;
}

function sumIn(currency: PaymentCurrency, rate: number | null, expenses: readonly AiPurchaseExpense[]): number | null {
  let sum = 0;
  for (const expense of expenses) {
    const amount = Number(expense.amount);
    if (expense.currency === currency) sum += amount;
    else if (!rate) return null;
    else sum += expense.currency === 'USD' ? amount * rate : amount / rate;
  }
  return round(sum);
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
