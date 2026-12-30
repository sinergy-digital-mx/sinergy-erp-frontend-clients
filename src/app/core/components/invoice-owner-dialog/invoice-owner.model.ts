export interface InvoiceOwnerSuggestion {
  order_id: string;
  folio: string;
  name: string;
  total: number;
  date: string;
  same_total: boolean;
}

/** Aviso del servidor: el RFC de la factura no es el del cliente o proveedor de la orden. */
export interface InvoiceOwnerMismatch {
  code: 'INVOICE_OWNER_MISMATCH';
  message: string;
  detail: string;
  kind: 'sale' | 'purchase';
  invoice: { folio: string | null; total: number | null };
  belongs_to: { rfc: string; name: string };
  expected: { rfc: string; name: string };
  can_keep: boolean;
  suggestions: InvoiceOwnerSuggestion[];
}

export type InvoiceOwnerChoice = { action: 'keep' } | { action: 'move'; order: InvoiceOwnerSuggestion };

/** El aviso dentro de un error HTTP, o null si el error es otro. */
export function readOwnerMismatch(error: unknown): InvoiceOwnerMismatch | null {
  const body = (error as { error?: Partial<InvoiceOwnerMismatch> } | null)?.error;
  return body?.code === 'INVOICE_OWNER_MISMATCH' ? (body as InvoiceOwnerMismatch) : null;
}
