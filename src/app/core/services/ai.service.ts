import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AiProviderField {
  key: 'api_key';
  label: string;
  placeholder: string;
  secret: boolean;
  help: string;
}

export interface AiProviderOption {
  code: string;
  label: string;
  description: string;
  fields: AiProviderField[];
  models: { id: string; label: string }[];
  default_model: string;
  key_url: string;
}

export interface AiSettings {
  provider: string | null;
  model: string | null;
  is_enabled: boolean;
  has_key: boolean;
  /** Últimos 4 de la llave («…abcd»); la llave nunca llega a la pantalla. */
  key_hint: string | null;
  last_tested_at: string | null;
  updated_at: string | null;
  provider_label: string | null;
  providers: AiProviderOption[];
  features: { code: string; label: string; description: string }[];
}

export interface DriverLicenseReading {
  is_license: boolean;
  first_name: string | null;
  last_name: string | null;
  license_number: string | null;
  license_type: string | null;
  is_federal: boolean;
  issuer: string | null;
  /** AAAA-MM-DD */
  expiry_date: string | null;
  is_expired: boolean;
  curp: string | null;
  rfc: string | null;
  /** RFC sin homoclave (10) sacado del CURP. */
  rfc_prefix: string | null;
}

export interface AiOrderProduct {
  id: string;
  name: string;
  sku: string | null;
  score?: number;
  /** Existencia disponible en la sucursal del borrador. */
  stock?: number;
  stock_uom?: string | null;
}

/** Unidad de un producto; `in_list`: tiene precio en la lista del cliente. */
export interface AiOrderUnit {
  product_id?: string;
  name: string;
  in_list: boolean;
}

export interface AiOrderCustomer {
  id: string;
  /** Nombre del cliente; si no tiene, la empresa. */
  name: string;
  /** Empresa o razón social (si es distinta del nombre). */
  detail?: string | null;
  default_route_id?: string | null;
}

export type AiOrderLineStatus = 'found' | 'ambiguous' | 'not_found';

/** Renglón del borrador: lo que pidió el cliente y el producto del catálogo (si ya se sabe). */
export interface AiOrderLine {
  ref: string;
  quantity: number | null;
  unit: string | null;
  note: string | null;
  status: AiOrderLineStatus;
  source: 'user' | 'learned' | 'catalog' | 'ai' | null;
  product: AiOrderProduct | null;
  options: AiOrderProduct[];
}

export interface AiOrderTurnResult {
  reply: string;
  customer: {
    status: 'found' | 'ambiguous' | 'not_found' | 'missing';
    hint: string | null;
    selected: AiOrderCustomer | null;
    options: AiOrderCustomer[];
  };
  lines: AiOrderLine[];
  /** Fecha de entrega que pidió el usuario (AAAA-MM-DD) o null. */
  delivery_date?: string | null;
  /** Hora de entrega que pidió el usuario (HH:mm) o null. */
  delivery_time?: string | null;
  /** Notas generales de la orden (las que había más las nuevas) o null. */
  notes?: string | null;
}

type PurchaseCurrency = 'MXN' | 'USD';

export interface AiPurchaseExpense {
  concept: string;
  /** Sin IVA. */
  amount: number | null;
  currency: PurchaseCurrency;
  /** Lo cobra el proveedor en su factura: suma a lo que se le paga. */
  include_in_invoice: boolean;
}

/** Renglón de la factura del proveedor y el producto del catálogo (si ya se sabe). */
export interface AiPurchaseLine extends AiOrderLine {
  code: string | null;
  unit_cost: number | null;
  /** Importe impreso en el documento. */
  amount: number | null;
  iva_percentage: number | null;
}

export interface AiPurchaseVendor {
  id: string;
  name: string;
  detail: string | null;
  vendor_type: string | null;
}

/** Datos de la orden que se leen del documento. */
export interface AiPurchaseHeader {
  currency: PurchaseCurrency | null;
  invoice_numbers: string[];
  pedimento_number: string | null;
  customs_date: string | null;
  customs_exchange_rate: number | null;
  delivery_date: string | null;
  notes: string | null;
  document_total: number | null;
}

export interface AiPurchaseTurnResult extends AiPurchaseHeader {
  reply: string;
  vendor: {
    status: 'found' | 'ambiguous' | 'not_found' | 'missing';
    hint: string | null;
    selected: AiPurchaseVendor | null;
    options: AiPurchaseVendor[];
  };
  lines: AiPurchaseLine[];
  expenses: AiPurchaseExpense[];
}

/** Unidad de un producto y lo que cobró el proveedor la última vez (null si nunca). */
export interface AiPurchaseUnit {
  product_id: string;
  uom_id: string;
  name: string;
  cost: number | null;
  currency: PurchaseCurrency | null;
  iva_percentage: number | null;
}

export interface AiPurchaseReview {
  units: AiPurchaseUnit[];
  /** Órdenes del mismo proveedor que ya tienen alguna de estas facturas. */
  duplicates: { id: string; folio: string; invoice: string }[];
}

/** Acción que propone el Asistente IA; se confirma en la pantalla. */
export type AiAssistantAction =
  | {
      type: 'chart';
      kind: 'columns' | 'bars';
      title: string;
      subtitle: string;
      format: 'number' | 'money';
      currency: string | null;
      points: Array<{ label: string; value: number; detail?: string }>;
      note: string | null;
    }
  | {
      type: 'create_driver';
      data: { first_name: string; last_name: string; email: string; phone: string; driver_license_number: string; driver_rfc: string };
    }
  | { type: 'navigate'; label: string; url: string; query?: Record<string, string> }
  | {
      type: 'send_whatsapp';
      message: string;
      /** Qué adjunto del chat mandar (1 = el primero); 0 = ninguno. */
      attachment_number: number;
      recipients: Array<{
        customer_id: string | null;
        name: string;
        detail: string;
        phones: Array<{ label: string; number: string }>;
        search: string;
      }>;
    }
  | {
      type: 'assign_product_photo';
      /** Qué foto adjunta del mensaje (1 = la primera). */
      image_number: number;
      products: Array<{ id: string; name: string; sku: string; search: string; photo_url: string | null; suggested: boolean }>;
    };

export interface AiAssistantTurnResult {
  reply: string;
  actions: AiAssistantAction[];
  tools_used: string[];
}

/** IA de la organización (Configuración › Inteligencia artificial) y funciones que la usan. */
@Injectable({ providedIn: 'root' })
export class AiService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.api}/tenant/ai`;

  getSettings(): Observable<AiSettings> {
    return this.http.get<AiSettings>(`${this.url}/settings`);
  }

  saveSettings(body: { provider: string; api_key?: string; model?: string; is_enabled?: boolean }): Observable<AiSettings> {
    return this.http.put<AiSettings>(`${this.url}/settings`, body);
  }

  removeSettings(): Observable<AiSettings> {
    return this.http.delete<AiSettings>(`${this.url}/settings`);
  }

  test(): Observable<{ ok: boolean; model: string }> {
    return this.http.post<{ ok: boolean; model: string }>(`${this.url}/settings/test`, {});
  }

  /** Crear orden con IA: un mensaje del chat con sus fotos, PDF o Excel. */
  salesOrderTurn(input: {
    message: string;
    /** Fotos (ya reducidas), PDF y hojas de cálculo. */
    files: { blob: Blob; name: string }[];
    history: { role: 'user' | 'assistant'; text: string }[];
    lines: { ref: string; quantity: number | null; unit: string | null; note?: string | null; product_id: string | null }[];
    customerId: string | null;
    branchId?: string | null;
    /** Notas generales del borrador. */
    notes?: string;
  }): Observable<AiOrderTurnResult> {
    const form = new FormData();
    form.append('message', input.message);
    form.append('history', JSON.stringify(input.history));
    form.append('lines', JSON.stringify(input.lines));
    if (input.customerId) form.append('customer_id', input.customerId);
    if (input.branchId) form.append('billing_branch_id', input.branchId);
    if (input.notes?.trim()) form.append('notes', input.notes.trim().slice(0, 500));
    input.files.forEach((file) => form.append('files', file.blob, file.name));
    return this.http.post<AiOrderTurnResult>(`${this.url}/sales-order/turn`, form);
  }

  /** Crear orden con IA: buscar un producto a mano. */
  searchOrderProducts(search: string, branchId: string | null = null): Observable<AiOrderProduct[]> {
    const params: Record<string, string> = { search };
    if (branchId) params['billing_branch_id'] = branchId;
    return this.http.get<AiOrderProduct[]>(`${this.url}/sales-order/products`, { params });
  }

  /** Crear orden con IA: recordar por cliente qué producto es cada referencia. */
  orderUnits(customerId: string, productIds: string[]): Observable<AiOrderUnit[]> {
    return this.http.post<AiOrderUnit[]>(`${this.url}/sales-order/units`, { customer_id: customerId, product_ids: productIds });
  }

  learnOrderAliases(customerId: string | null, items: { ref: string; product_id: string }[]): Observable<{ saved: number }> {
    return this.http.post<{ saved: number }>(`${this.url}/sales-order/learn`, { customer_id: customerId ?? undefined, items });
  }

  /** Crear orden de compra con IA: un mensaje del chat (texto, fotos, PDF o Excel). */
  purchaseOrderTurn(input: {
    message: string;
    files: { blob: Blob; name: string }[];
    history: { role: 'user' | 'assistant'; text: string }[];
    draft: AiPurchaseHeader & {
      lines: (Pick<AiPurchaseLine, 'ref' | 'code' | 'quantity' | 'unit' | 'unit_cost' | 'amount' | 'iva_percentage' | 'note'> & {
        product_id: string | null;
      })[];
      expenses: AiPurchaseExpense[];
    };
    vendorId: string | null;
    branchId: string | null;
  }): Observable<AiPurchaseTurnResult> {
    const form = new FormData();
    form.append('message', input.message);
    form.append('history', JSON.stringify(input.history));
    form.append('draft', JSON.stringify(input.draft));
    if (input.vendorId) form.append('vendor_id', input.vendorId);
    if (input.branchId) form.append('billing_branch_id', input.branchId);
    input.files.forEach((file) => form.append('files', file.blob, file.name));
    return this.http.post<AiPurchaseTurnResult>(`${this.url}/purchase-order/turn`, form);
  }

  searchPurchaseProducts(search: string, branchId: string | null = null): Observable<AiOrderProduct[]> {
    const params: Record<string, string> = { search };
    if (branchId) params['billing_branch_id'] = branchId;
    return this.http.get<AiOrderProduct[]>(`${this.url}/purchase-order/products`, { params });
  }

  /** Unidades y último costo de los productos, y facturas que ya están en otra orden. */
  purchaseOrderReview(vendorId: string | null, productIds: string[], invoiceNumbers: string[]): Observable<AiPurchaseReview> {
    return this.http.post<AiPurchaseReview>(`${this.url}/purchase-order/review`, {
      vendor_id: vendorId ?? undefined,
      product_ids: productIds,
      invoice_numbers: invoiceNumbers,
    });
  }

  learnPurchaseAliases(vendorId: string, items: { ref: string; code?: string; product_id: string }[]): Observable<{ saved: number }> {
    return this.http.post<{ saved: number }>(`${this.url}/purchase-order/learn`, { vendor_id: vendorId, items });
  }

  /** Asistente IA: un mensaje del chat con fotos o PDF. El historial es solo texto. */
  assistantTurn(input: {
    message: string;
    files: { blob: Blob; name: string }[];
    history: { role: 'user' | 'assistant'; text: string }[];
  }): Observable<AiAssistantTurnResult> {
    const form = new FormData();
    form.append('message', input.message);
    form.append('history', JSON.stringify(input.history));
    input.files.forEach((file) => form.append('files', file.blob, file.name));
    return this.http.post<AiAssistantTurnResult>(`${this.url}/assistant/turn`, form);
  }

  /** Envía por WhatsApp lo confirmado en la tarjeta del asistente (texto y/o imagen o PDF). */
  assistantWhatsapp(input: {
    phone: string;
    customerId: string | null;
    savePhone: boolean;
    message: string;
    file: { blob: Blob; name: string } | null;
  }): Observable<{ status: string; phone: string; phone_saved: boolean }> {
    const form = new FormData();
    form.append('phone', input.phone);
    if (input.customerId) form.append('customer_id', input.customerId);
    if (input.savePhone) form.append('save_phone', 'true');
    if (input.message) form.append('message', input.message);
    if (input.file) form.append('file', input.file.blob, input.file.name);
    return this.http.post<{ status: string; phone: string; phone_saved: boolean }>(`${this.url}/assistant/whatsapp`, form);
  }

  readDriverLicense(image: Blob, fileName = 'licencia.jpg'): Observable<DriverLicenseReading> {
    const form = new FormData();
    form.append('file', image, fileName);
    return this.http.post<DriverLicenseReading>(`${this.url}/driver-license/read`, form);
  }
}
