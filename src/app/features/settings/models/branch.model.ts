export interface BranchWarehouse {
  id?: string;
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
  status?: 'active' | 'inactive';
  /** Ya tiene inventario o movimientos: no se borra, se mueve y queda inactivo. */
  in_use?: boolean;
  metadata?: Record<string, unknown> | null;
}

export interface Branch {
  id: string;
  fiscal_configuration_id: string;
  name?: string;
  code?: string;
  prefix?: string | null;
  address: string;
  city: string;
  state: string;
  country: string;
  postal_code: string;
  phone: string | null;
  latitude?: number | null;
  longitude?: number | null;
  status: number;
  /** Venta directa en POS (1) o Ventas y Caja (0); solo con el submódulo pos_direct_sale. */
  pos_direct_sale?: number;
  display_name: string;
  warehouses_count?: number;
  warehouses?: BranchWarehouse[];
  created_at: string;
  updated_at: string;
}

export interface CreateBranchDto {
  pos_direct_sale?: number;
  name: string;
  prefix?: string | null;
  address: string;
  city: string;
  state: string;
  country: string;
  postal_code: string;
  phone?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  status?: number;
  warehouses?: BranchWarehouse[];
}

export interface UpdateBranchDto {
  pos_direct_sale?: number;
  name?: string;
  prefix?: string | null;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  phone?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  status?: number;
  warehouses?: BranchWarehouse[];
}
