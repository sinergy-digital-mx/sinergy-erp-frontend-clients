export type RemissionPaymentMethod = 'cash' | 'transfer' | 'check' | 'card';

export interface RemissionCustomer {
  customer_id: number;
  customer_name: string;
  rfc: string | null;
  orders_count: number;
  to_invoice: number;
  pending: number;
}

export interface RemissionOrder {
  id: string;
  folio: string;
  created_at: string;
  general_status: string;
  fiscal_configuration_id: string;
  issuer: string | null;
  currency: string;
  products: number;
  total: number;
  paid: number;
  pending: number;
  /** Tiene productos sin kilos capturados. */
  to_weigh: boolean;
  invoice: { id: string; folio: string; ppd: boolean } | null;
}

export interface RemissionDetail {
  customer: {
    id: number;
    name: string;
    razon_social: string | null;
    rfc: string | null;
    postal_code: string | null;
    regimen: string | null;
  };
  orders: RemissionOrder[];
}

export interface InvoiceRemissionsPayload {
  customer_id: number;
  order_ids: string[];
  uso_cfdi: string;
  metodo_pago: 'PUE' | 'PPD';
  forma_pago?: string;
  regimen_fiscal?: string;
}

export interface InvoiceRemissionsResult {
  id: string;
  folio: string;
  uuid: string | null;
  total: number;
  orders: string[];
}

export interface PayRemissionsPayload {
  customer_id: number;
  order_ids: string[];
  amount?: number;
  payment_method: RemissionPaymentMethod;
  payment_date: string;
  reference_number?: string;
  expected_pending: number;
}

export interface PayRemissionsResult {
  amount: number;
  orders: { folio: string; amount: number }[];
  /** Orden en la que se detuvo el registro, si falló alguna. */
  failure: string | null;
  complement: { stamped: boolean; message: string | null };
}
