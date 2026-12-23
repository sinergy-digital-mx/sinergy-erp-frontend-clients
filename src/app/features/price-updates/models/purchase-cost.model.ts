/** Contratos del API de costos de compra (`/tenant/price-updates/costs`). */

export type PurchaseCostFilter = 'all' | 'recent' | 'up' | 'down' | 'missing';

export interface PurchaseCostRow {
  id: string;
  code: string;
  name: string;
  unit: string;
  /** Presentación en la que se da el costo ("caja") y cuántas unidades base trae. */
  cost_unit: string | null;
  cost_divisor: number;
  cost: number | null;
  previous_cost: number | null;
  note: string | null;
  updated_at: string | null;
  updated_by_name: string | null;
  dependents: Array<{
    id: string;
    name: string;
    code: string;
    unit: string;
    operation: 'divide' | 'multiply' | 'add';
    value: number;
  }>;
}

export interface PurchaseCostSheet {
  data: PurchaseCostRow[];
  meta: { page: number; limit: number; total: number };
  stats: { products: number; recent: number; up: number; down: number; missing: number };
}

/** Versión del costo de un producto (v1 = el primero que se capturó). */
export interface PurchaseCostLog {
  version: number;
  cost: number;
  previous_cost: number | null;
  note: string | null;
  created_at: string;
  created_by_name: string | null;
}
