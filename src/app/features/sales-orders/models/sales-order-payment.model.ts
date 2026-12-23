import { SalesPaymentStatus } from './sales-order.model';

export type SalesOrderPaymentMethod = 'cash' | 'card' | 'transfer' | 'check' | 'mixed';
export type SalesOrderPaymentSource = 'manual' | 'pos_cobranza';
export type SalesOrderPaymentCurrency = 'MXN' | 'USD';

export interface SalesOrderPaymentDisplayLine {
  method?: string;
  label?: string;
  amount_mxn?: number | string | null;
  amount_usd?: number | string | null;
}

export interface SalesOrderPaymentDisplay {
  lines?: SalesOrderPaymentDisplayLine[];
}

export interface SalesOrderPaymentDocument {
  id: string;
  payment_id?: string;
  file_name?: string;
  file_size?: number;
  notes?: string | null;
  url?: string;
  uploaded_at?: string;
}

export interface SalesOrderPayment {
  id: string;
  amount: number | string;
  payment_date: string;
  payment_method: SalesOrderPaymentMethod | string;
  currency?: SalesOrderPaymentCurrency | string;
  /** Lo que entregó el cliente; `amount` es lo que baja del saldo. */
  received_currency?: SalesOrderPaymentCurrency | null;
  received_amount?: number | null;
  exchange_rate?: number | null;
  reference_number?: string | null;
  notes?: string | null;
  source?: SalesOrderPaymentSource | string;
  source_label?: string | null;
  documents?: SalesOrderPaymentDocument[];
  created_by?: string;
  created_by_name?: string;
  created_at?: string;
  updated_at?: string;
}

export interface SalesOrderPaymentsSummary {
  order_total?: number | string;
  amount_paid: number | string;
  amount_pending: number | string;
  payment_status: SalesPaymentStatus | string;
  currency?: SalesOrderPaymentCurrency | string;
  credit_notes_total?: number | string;
  customer_credit?: number | string;
}

/** Saldo al tipo de cambio del día del pago. */
export interface SalesOrderPaymentQuote {
  /** `false`: la empresa no usa esta conversión. */
  enabled: boolean;
  /** La orden se debe en dólares. */
  usd_debt?: boolean;
  debt_rate?: number | null;
  exchange_rate?: number | null;
  pending_mxn?: number;
  pending_usd?: number | null;
}

export interface RegisterSalesOrderPaymentPayload {
  amount: number;
  payment_date: string;
  payment_method: SalesOrderPaymentMethod;
  currency?: SalesOrderPaymentCurrency;
  reference_number?: string;
  notes?: string;
}

export interface RegisterSalesOrderPaymentResponse {
  payment: SalesOrderPayment;
  summary: SalesOrderPaymentsSummary;
}

export interface SalesOrderPaymentsListResponse {
  payments?: SalesOrderPayment[];
  summary?: SalesOrderPaymentsSummary;
  data?: {
    payments?: SalesOrderPayment[];
    summary?: SalesOrderPaymentsSummary;
  };
}

export const SALES_ORDER_PAYMENT_METHOD_LABELS: Record<SalesOrderPaymentMethod, string> = {
  cash: 'Efectivo',
  card: 'Tarjeta',
  transfer: 'Transferencia',
  check: 'Cheque',
  mixed: 'Mixto',
};

export function salesOrderPaymentMethodLabel(method?: string | null): string {
  if (!method) return '—';
  const key = method.toLowerCase();
  if (key === 'credit') return 'Crédito';
  if (key === 'check') return 'Cheque';
  return SALES_ORDER_PAYMENT_METHOD_LABELS[key as SalesOrderPaymentMethod] ?? method;
}

export function salesOrderPaymentSourceLabel(
  payment?: Pick<SalesOrderPayment, 'source' | 'source_label'> | null
): string {
  const fromApi = payment?.source_label?.trim();
  if (fromApi) {
    return fromApi;
  }
  if (payment?.source === 'pos_cobranza') return 'POS Caja';
  if (payment?.source === 'advance') return 'Anticipo';
  return 'Cobrada manual';
}

export function isManualSalesOrderPayment(payment: SalesOrderPayment): boolean {
  return (payment.source ?? 'manual') === 'manual';
}
