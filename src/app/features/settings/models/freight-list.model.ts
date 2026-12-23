/** Desde `pieces` piezas, cada pieza paga `price` (IVA incluido). */
export interface FreightTier {
  pieces: number;
  price: number;
}

export interface FreightListProduct {
  id: string;
  sku: string;
  name: string;
}

export interface FreightList {
  id: string;
  name: string;
  tiers: FreightTier[];
  is_active: boolean;
  products: FreightListProduct[];
}

export type SaveFreightList = Pick<FreightList, 'name' | 'tiers' | 'is_active'>;
