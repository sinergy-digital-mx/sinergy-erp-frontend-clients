/** Contratos del API de versiones de listas de precio (`/tenant/price-updates/versions`). */

import { PurchaseCostLog } from './purchase-cost.model';

export type VersionStatus = 'draft' | 'published' | 'superseded';
export type VersionDisplayStatus = 'draft' | 'active' | 'expired' | 'superseded';
export type SheetFilter = 'all' | 'cost_changed' | 'cost_up' | 'cost_down' | 'price_changed' | 'no_purchase' | 'no_price' | 'cost_pending';

export interface VersionSummary {
  id: string;
  number: number;
  name: string;
  status: VersionStatus;
  display_status: VersionDisplayStatus;
  valid_from: string | null;
  valid_to: string | null;
  notes: string | null;
  price_list_ids: string[];
  editable_list_ids: string[];
  product_count: number;
  changed_prices: number;
  changed_products: number;
  cost_changed: number;
  send_count: number;
  customers_sent: number;
  base_version: { id: string; name: string; number: number } | null;
  created_at: string;
  created_by_name: string | null;
  published_at: string | null;
  published_by_name: string | null;
  superseded_at: string | null;
}

export interface PriceListOption {
  id: string;
  name: string;
  list_number: number | null;
  margin_percent: number | null;
  label: string;
  /** Razón social de la lista (null = todas). */
  razon_social?: string | null;
}

export interface VersionListResponse {
  data: VersionSummary[];
  current_id: string | null;
  draft_id: string | null;
  price_lists: PriceListOption[];
}

export interface VersionList {
  id: string;
  name: string;
  list_number: number | null;
  margin_percent: number | null;
  label: string;
  is_active: boolean;
  /** Razón social de la lista (null = todas). */
  razon_social?: string | null;
  editable: boolean;
  price_count: number;
  changed_count: number;
  /** Productos con margen propio en esta lista (o que copian el precio de otra). */
  product_margins?: number;
}

export interface VersionStats {
  products: number;
  cost_changed: number;
  cost_up: number;
  cost_down: number;
  price_changed: number;
  no_purchase: number;
  no_price: number;
  /** Productos con un costo de Compras más nuevo que el del borrador. */
  cost_pending?: number;
}

export interface VersionDetail {
  version: VersionSummary;
  lists: VersionList[];
  /** Listas activas que no están en el borrador. */
  available_lists?: PriceListOption[];
  stats: VersionStats;
}

/** Cambios de una lista desde el engrane (nombre y margen). */
export interface ListChange {
  name?: string;
  margin_percent?: number | null;
}

export interface VersionUom {
  id: string;
  name: string;
  factor: number;
  is_base: boolean;
}

export interface VersionPrice {
  price_list_id: string;
  product_uom_id: string;
  price: number;
  previous_price: number | null;
}

export interface PurchaseRef {
  folio: string;
  purchased_at: string;
}

/** Cómo se calcula el precio de un producto (si no hay regla: margen de la lista sobre la unidad base). */
export interface ProductPriceRule {
  /** Presentación del costo ("caja") y cuántas unidades base trae (9.4). */
  cost_unit: string | null;
  cost_divisor: number;
  rounding: 'none' | 'unit' | 'cost_unit';
  /** Margen propio por lista. */
  margins: Record<string, number>;
  /** Listas que copian el precio de otra. */
  mirrors: Record<string, string>;
  /** Producto del que sale el precio (el kilo sale de la caja). */
  source: {
    product_id: string;
    name: string;
    code: string;
    operation: 'divide' | 'multiply' | 'add';
    value: number;
  } | null;
}

/** Cambios de un producto en el borrador; se guardan juntos. */
export interface ProductPriceChanges {
  /** Costo base. `null` = automático; ausente = sin cambio. */
  average_cost?: number | null;
  cost_1?: number | null;
  note?: string | null;
  cost_unit?: string | null;
  cost_divisor?: number;
  source_value?: number;
  margins?: Array<{ price_list_id: string; margin_percent: number | null }>;
  prices?: Array<{ price_list_id: string; product_uom_id: string; price: number }>;
}

export interface VersionRow {
  id: string;
  sku: string;
  code: string;
  name: string;
  is_active: boolean;
  uoms: VersionUom[];
  cost_1: number | null;
  cost_2: number | null;
  average_cost: number | null;
  average_is_manual: boolean;
  previous_average_cost: number | null;
  /** Precio actual del catálogo por lista y unidad (lo que hoy se vende). */
  current_prices?: { price_list_id: string; product_uom_id: string; price: number }[];
  cost_change_pct: number | null;
  /** Nota de quien pone los precios. */
  note?: string | null;
  rule?: ProductPriceRule | null;
  /** Último costo de Compras en esta versión. */
  purchase_cost?: { cost: number; updated_at: string | null } | null;
  /** Versión del costo de Compras que usa esta lista; en el kilo, la de su caja. */
  purchase_entry?: PurchaseEntry | null;
  /** Compras cambió el costo después de traerlo al borrador; `product_id` es donde se captura (la caja del kilo). */
  pending_cost?: { product_id: string; cost: number; updated_at: string } | null;
  /** Costo del producto del que sale este (280 por caja). */
  source_cost?: { cost: number | null; purchase_cost: number | null; unit: string } | null;
  /** Productos cuyo precio sale de este. */
  dependents?: Array<{ id: string; name: string; code: string }>;
  purchase_1: PurchaseRef | null;
  purchase_2: PurchaseRef | null;
  prices: VersionPrice[];
}

export interface PurchaseEntry {
  product_id: string;
  version: number;
  versions: number;
  cost: number;
  note: string | null;
  updated_at: string;
  updated_by_name: string | null;
}

/** Versiones del costo de compra y precios en las listas ya publicadas. */
export interface ProductHistory {
  cost_product_id: string;
  costs: PurchaseCostLog[];
  prices: Array<{
    id: string;
    name: string;
    published_at: string | null;
    prices: Array<{ price_list_id: string; product_uom_id: string; price: number }>;
  }>;
}

export interface VersionSheet {
  data: VersionRow[];
  meta: { page: number; limit: number; total: number };
}

export interface Recipient {
  customer_id: string;
  name: string;
  email: string | null;
  additional_email: string | null;
  assigned: boolean;
  last_sent_at: string | null;
}

export interface SendLog {
  id: string;
  price_list_id: string;
  price_list_name: string | null;
  customer_id: string | null;
  customer_name: string | null;
  channel: 'email' | 'download';
  formats: string;
  to_email: string | null;
  subject: string | null;
  status: 'sent' | 'failed';
  error_message: string | null;
  sent_by_name: string | null;
  sent_at: string;
}

export interface SendResult {
  sent: number;
  failed: number;
  results: Array<{ email: string; customer_id: string | null; status: 'sent' | 'failed'; error: string | null }>;
}
