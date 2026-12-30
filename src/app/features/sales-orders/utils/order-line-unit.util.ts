import type { AiOrderUnit } from '../../../core/services/ai.service';
import { findUomByText } from '../../../core/utils/uom-match.util';

/**
 * Unidad en que se le vende el producto al cliente. Manda su lista de precios; lo que dice el documento
 * solo decide si la lista tiene ese producto en varias unidades. Sin precio en su lista: la pedida, si
 * el producto la tiene, o la base.
 */
export function resolveOrderUnit(requested: string | null, units: readonly AiOrderUnit[] | undefined): string | null {
  if (!units?.length) return requested;
  const listed = units.filter((unit) => unit.in_list);
  const options = listed.length ? listed : units;
  return (findUomByText(options, requested) ?? options[0]).name;
}

/** El documento pide en otra unidad que la de venta: hay que revisar la cantidad. */
export function isOtherUnit(requested: string | null, sold: string | null): boolean {
  return !!requested?.trim() && !!sold && !findUomByText([{ name: sold }], requested);
}
