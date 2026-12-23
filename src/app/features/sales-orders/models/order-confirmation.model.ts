export type OrderConfirmationDocument = 'invoice' | 'remission' | 'order';

export interface OrderConfirmationCompose {
  folio: string;
  customer_name: string;
  /** El cliente ya tiene destino guardado. */
  configured: boolean;
  whatsapp: boolean;
  phone: string;
  group: { id: string; name: string } | null;
  send_email: boolean;
  email: string;
  documents: { key: OrderConfirmationDocument; label: string }[];
  last_sent: { to_phone: string; status: string; created_at: string } | null;
}

export interface OrderConfirmationPayload {
  whatsapp?: { phone?: string; group_id?: string; group_name?: string };
  email?: { to: string };
  document?: OrderConfirmationDocument;
  remember?: boolean;
}

export interface OrderConfirmationChannelResult {
  sent: boolean;
  to: string;
  message?: string;
}

export interface OrderConfirmationResult {
  whatsapp?: OrderConfirmationChannelResult;
  email?: OrderConfirmationChannelResult;
}
