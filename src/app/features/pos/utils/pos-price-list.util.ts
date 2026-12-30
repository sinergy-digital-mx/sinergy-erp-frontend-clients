import { PriceListOptionLike, resolvePriceListOption } from '../../../core/utils/price-list-fallback.util';

export interface PosCustomerPriceList {
  price_list_id: string;
  is_default: boolean;
  list_number?: number | null;
  name?: string;
  fiscal_configuration_id?: string | null;
}

/** Lista del cliente para la razón social de la venta: la predeterminada o la primera que aplique. */
export function customerPriceListFor(
  lists: readonly PosCustomerPriceList[],
  fiscalConfigurationId?: string | null,
): PosCustomerPriceList | null {
  const rows = lists.filter(
    (row) => !fiscalConfigurationId || !row.fiscal_configuration_id || row.fiscal_configuration_id === fiscalConfigurationId,
  );
  return rows.find((row) => row.is_default) ?? rows[0] ?? null;
}

/**
 * Lista con la que entra un producto: la del cliente; si ahí no tiene precio, la siguiente que sí;
 * sin cliente o sin lista asignada, la primera que manda el servidor.
 */
export function defaultPosPricingOption<T extends PriceListOptionLike>(
  options: readonly T[],
  customerList: PosCustomerPriceList | null,
): T | null {
  const resolved = resolvePriceListOption(options, customerList?.price_list_id, customerList?.list_number);
  return resolved?.option ?? options[0] ?? null;
}
