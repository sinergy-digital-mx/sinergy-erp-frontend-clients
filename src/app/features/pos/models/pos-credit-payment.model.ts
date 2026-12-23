import { PosSaleReceipt } from './pos-receipt.model';

export type PosCreditPaymentMethod = 'cash' | 'card' | 'transfer' | 'check';

/** none: no lo lleva · stamped: timbrado · failed: falta y se puede reintentar. */
export type PosCreditComplementStatus = 'none' | 'pending' | 'stamping' | 'stamped' | 'failed';

export interface PosCreditCustomer {
  customer_id: number;
  customer_name: string;
  rfc: string | null;
  orders_count: number;
  pending_mxn: number;
  oldest_at: string;
}

/** Crédito del cliente en la razón social, en pesos (`limit` va en su moneda). */
export interface PosCreditSummary {
  limit: number | null;
  currency: 'MXN' | 'USD';
  limit_mxn: number | null;
  days: number | null;
  used_mxn: number;
  /** Negativo si ya se pasó del límite. */
  available_mxn: number | null;
  overdue_mxn: number;
}

export interface PosCreditOrderDetail {
  id: string;
  folio: string;
  seller_name: string | null;
  notes: string | null;
  lines: Array<{ id: string; name: string; quantity: number; uom: string | null; total_mxn: number }>;
  payments: Array<{ id: string; amount_mxn: number; payment_date: string; method_label: string; reference: string | null }>;
}

/** Orden a crédito con saldo. Si la orden es en dólares, `pending_mxn` son esos dólares al tipo de cambio del día. */
export interface PosCreditOrder {
  id: string;
  folio: string;
  created_at: string;
  branch_name: string | null;
  document_currency: 'MXN' | 'USD';
  due_date: string | null;
  overdue: boolean;
  total_mxn: number;
  paid_mxn: number;
  pending_mxn: number;
  exchange_rate: number | null;
  pending_usd: number | null;
  /** La orden se debe en dólares. */
  usd_debt: boolean;
  invoice: { folio: string; needs_complement: boolean } | null;
}

export interface RegisterPosCreditPayment {
  request_id: string;
  customer_id: number;
  payment_method: PosCreditPaymentMethod;
  currency: 'MXN' | 'USD';
  reference_number?: string;
  allocations: Array<{ sales_order_id: string; amount: number }>;
  /** Tipo de cambio del día que vio la cajera. */
  exchange_rate?: number;
  collected_by_user_id?: string;
}

export interface PosCreditPaymentResult {
  id: string;
  folio: string;
  created_at: string;
  customer_name: string;
  method_label: string;
  reference: string | null;
  currency: 'MXN' | 'USD';
  amount: number;
  exchange_rate: number | null;
  amount_mxn: number;
  lines: Array<{
    sales_order_id: string;
    folio: string;
    invoice: string | null;
    amount: number;
    amount_mxn: number;
    balance_mxn: number;
    /** Solo si la orden es en dólares. */
    balance_usd: number | null;
  }>;
  /** Lo que debe hoy el cliente en todas sus órdenes a crédito. */
  customer_balance_mxn: number;
  complement_status: PosCreditComplementStatus;
  complement_error: string | null;
  complements: Array<{ id: string; folio: string; uuid: string }>;
  ticket: PosSaleReceipt;
}

export interface PosCreditPaymentRow {
  id: string;
  folio: string;
  created_at: string;
  customer_name: string;
  method_label: string;
  currency: 'MXN' | 'USD';
  amount: number;
  amount_mxn: number;
  orders_count: number;
  complement_status: PosCreditComplementStatus;
  complement_error: string | null;
}
