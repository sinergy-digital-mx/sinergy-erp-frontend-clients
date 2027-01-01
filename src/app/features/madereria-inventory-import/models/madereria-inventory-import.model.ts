export interface MadereriaInventoryImportCreatedProduct {
  sku: string;
  name: string;
  row_number: number;
  uom: string | null;
  sat_clave: string | null;
  price: number | null;
  cost: number | null;
  quantity: number | null;
}

export interface MadereriaInventoryImportSkippedRow {
  sku: string;
  row_number: number;
  reason: string;
}

export interface MadereriaInventoryImportError {
  sku?: string;
  row_number?: number;
  reason?: string;
  message?: string;
}

export interface MadereriaInventoryImportResult {
  warehouse_id: string;
  warehouse_name: string;
  file_rows: number;
  products_existing: number;
  products_created: MadereriaInventoryImportCreatedProduct[];
  prices_created: number;
  prices_kept: number;
  costs_created: number;
  costs_updated: number;
  batches_created: number;
  /** Lotes anteriores que quedaron en cero al reemplazar. */
  batches_replaced: number;
  sat_claves_saved?: number;
  uoms_created?: string[];
  skipped: MadereriaInventoryImportSkippedRow[];
  errors: MadereriaInventoryImportError[] | string[];
}

export type MadereriaInventoryImportJobStatus = 'queued' | 'processing' | 'completed' | 'failed';

export interface MadereriaInventoryImportJob {
  id: string;
  status: MadereriaInventoryImportJobStatus;
  total: number;
  processed: number;
  percent: number;
  current_sku: string | null;
  message: string | null;
  result: MadereriaInventoryImportResult | null;
  error: string | null;
}

/** Qué hacer con la existencia que ya tiene el almacén. */
export type StockMode = 'add' | 'replace';

export interface WarehouseStock {
  batches: number;
  products: number;
}

export type OrganizationResetGroup =
  | 'shipments'
  | 'audits'
  | 'transfers'
  | 'sales_orders'
  | 'purchase_orders'
  | 'inventory'
  | 'quotations_and_shifts';

export interface OrganizationResetState {
  status: 'idle' | 'running' | 'completed' | 'failed';
  percent: number;
  message: string;
  deleted: Partial<Record<OrganizationResetGroup, number>> | null;
  kept_invoices: number;
  error: string | null;
  finished_at: string | null;
}

export interface OrganizationResetPreview {
  can_reset: boolean;
  counts: { group: OrganizationResetGroup; table: string; total: number }[];
  real_invoices: number;
  locked_reason: string | null;
  state: OrganizationResetState;
}
