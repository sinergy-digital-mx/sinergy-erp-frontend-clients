export interface Warehouse {
  id: string;
  tenant_id: string;
  name: string;
  code: string;
  prefix?: string | null;
  description?: string;
  street?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  country?: string;
  latitude?: number | null;
  longitude?: number | null;
  fiscal_configuration_id?: string;
  billing_branch_id?: string;
  billing_branch?: {
    id: string;
    code?: string;
    fiscal_configuration?: {
      id: string;
      razon_social?: string;
      rfc?: string;
    } | null;
  } | null;
  status: 'active' | 'inactive';
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface CreateWarehouseDto {
  name: string;
  code?: string;
  prefix?: string | null;
  description?: string;
  street?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  country?: string;
  latitude?: number | null;
  longitude?: number | null;
  billing_branch_id?: string;
  status?: 'active' | 'inactive';
  metadata?: Record<string, any>;
}

export interface UpdateWarehouseDto extends Partial<CreateWarehouseDto> {}

export interface WarehouseListResponse {
  data: Warehouse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface WarehouseQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: 'active' | 'inactive';
  billing_branch_id?: string;
  state?: string;
  country?: string;
  code?: string;
}

/** Qué pasa si se quita el almacén (GET tenant/warehouses/:id/removal). */
export interface WarehouseRemovalSummary {
  id: string;
  name: string;
  status: string;
  in_use: boolean;
  batches: number;
  products: number;
  open_transfers: number;
  open_orders: number;
  blocker: string | null;
  destinations: Array<{ id: string; name: string; prefix: string | null }>;
}

export interface WarehouseRemovalResult {
  id: string;
  status: 'inactive';
  transfer_folio: string | null;
  batches_moved: number;
}
