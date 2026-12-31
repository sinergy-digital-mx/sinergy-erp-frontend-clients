export type CreditNoteReason = 'not_received' | 'damaged' | 'quantity' | 'price' | 'discount' | 'other';

export const CREDIT_NOTE_REASONS: ReadonlyArray<{ id: CreditNoteReason; label: string }> = [
  { id: 'not_received', label: 'No recibió el producto' },
  { id: 'damaged', label: 'Producto en mal estado' },
  { id: 'quantity', label: 'Se facturó cantidad de más' },
  { id: 'price', label: 'Precio mal facturado' },
  { id: 'discount', label: 'Descuento acordado después' },
  { id: 'other', label: 'Otro' },
];

/** Con estos motivos se corrige el precio, no la cantidad. */
export const PRICE_REASONS: ReadonlyArray<CreditNoteReason> = ['price', 'discount'];

export function creditNoteReasonLabel(code: string | null | undefined): string {
  return CREDIT_NOTE_REASONS.find((item) => item.id === code)?.label ?? 'Sin motivo';
}

export interface CreditNoteItem {
  description: string;
  unit: string;
  quantity: number;
  unit_price: number | null;
  total: number;
}

/** Orden facturada con producto que el cliente no recibió y sin nota. */
export interface CreditNoteReturn {
  sales_order_id: string;
  order_folio: string;
  customer_id: number;
  customer: string;
  invoice_id: string;
  invoice_folio: string;
  currency: string;
  amount: number;
  products: number;
  created_at: string;
}

interface CreditNoteBase {
  id: string;
  origin: 'return' | 'claim' | null;
  reason_code: string | null;
  notes: string | null;
  amount: number;
  currency: string;
  sales_order_id: string;
  order_folio: string;
  customer_id: number;
  customer: string;
  invoice_id: string | null;
  invoice_folio: string | null;
  requested_by_name: string | null;
  approved_by_name: string | null;
  lines: CreditNoteItem[];
}

export interface CreditNoteRequest extends CreditNoteBase {
  status: 'approval' | 'ready' | 'rejected';
  created_at: string;
  resolution_note: string | null;
  can_resolve: boolean;
}

export interface CreditNote extends CreditNoteBase {
  folio: string;
  reason_text: string | null;
  stamped_at: string;
  stamped_by_name: string | null;
  state: 'live' | 'cancelling' | 'cancelled';
  demo: boolean;
  applied: number;
  in_favor: number;
}

export interface CreditNoteList {
  free_amount: number | null;
  can_approve: boolean;
  credit_balance: Array<{ currency: string; amount: number }>;
  returns: CreditNoteReturn[];
  requests: CreditNoteRequest[];
  notes: CreditNote[];
  total: number;
  month: { count: number; amount: number };
}

export interface CreditNoteQuery {
  customer_id?: number | string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface CreditableInvoice {
  id: string;
  folio: string;
  customer: string;
  orders: string;
  date: string;
  currency: string;
  total: number;
  available: number;
}

export interface CreditableProduct {
  index: number;
  order_id: string;
  description: string;
  unit: string;
  quantity: number;
  remaining_quantity: number;
  unit_price: number;
  tax_factor: number;
}

export interface CreditableInvoiceDetail {
  id: string;
  folio: string;
  date: string;
  customer: string;
  currency: string;
  total: number;
  available: number;
  orders: Array<{ id: string; folio: string; pending: number }>;
  concepts: CreditableProduct[];
  returned: {
    lines: Array<{ concept: number; quantity: number }>;
    amount: number;
    unmatched: number;
    reason: string | null;
  } | null;
  free_amount: number | null;
  free_used: number;
}

export interface CreateCreditNote {
  invoice_id: string;
  from_return?: boolean;
  lines: Array<{ concept: number; quantity: number; unit_price?: number }>;
  reason: CreditNoteReason;
  notes?: string;
}

export interface CreatedCreditNote {
  id: string;
  status: 'approval' | 'ready';
  amount: number;
}

export interface StampedCreditNote {
  id: string;
  folio: string;
  total: number;
  applied: number;
  in_favor: number;
}
