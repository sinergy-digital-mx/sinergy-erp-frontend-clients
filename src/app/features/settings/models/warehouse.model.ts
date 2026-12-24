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

/** Algo vivo que apunta al almacén y se mueve con él. */
export interface WarehouseDependency {
  key: string;
  label: string;
  count: number;
  detail: string | null;
  /** Los primeros folios; `count` trae el total. */
  folios: string[];
}

export interface WarehouseRemovalDestination {
  id: string;
  name: string;
  prefix: string | null;
}

/** Qué se mueve si se quita el almacén (GET tenant/warehouses/:id/removal). */
export interface WarehouseRemovalSummary {
  id: string;
  name: string;
  status: string;
  in_use: boolean;
  dependencies: WarehouseDependency[];
  blocker: string | null;
  destinations: WarehouseRemovalDestination[];
}

export interface WarehouseRemovalResult {
  id: string;
  status: 'inactive';
  destination: WarehouseRemovalDestination | null;
  moved: WarehouseDependency[];
}
