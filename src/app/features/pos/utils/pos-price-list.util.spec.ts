import { PosPricingOption } from '../models/pos-inventory-summary.model';
import { customerPriceListFor, defaultPosPricingOption } from './pos-price-list.util';

const option = (list_number: number, price: number): PosPricingOption => ({
  price_list_id: `l${list_number}`,
  price_list_name: `Lista ${list_number}`,
  list_number,
  price,
  iva_percentage: 0,
  ieps_percentage: 0,
});
const list = (list_number: number, extra = {}) => ({ price_list_id: `l${list_number}`, list_number, is_default: false, ...extra });

describe('defaultPosPricingOption', () => {
  const options = [option(3, 30), option(2, 20), option(5, 50)];

  it('usa la lista del cliente', () => {
    expect(defaultPosPricingOption(options, list(5))?.price).toBe(50);
  });

  it('si su lista no tiene precio toma la siguiente', () => {
    expect(defaultPosPricingOption(options, list(4))?.price).toBe(50);
  });

  it('sin cliente toma la primera y sin precios nada', () => {
    expect(defaultPosPricingOption(options, null)?.price).toBe(30);
    expect(defaultPosPricingOption([], list(5))).toBeNull();
  });
});

describe('customerPriceListFor', () => {
  it('prefiere la predeterminada de la razón social', () => {
    const lists = [list(2, { fiscal_configuration_id: 'a', is_default: true }), list(3), list(4, { is_default: true })];
    expect(customerPriceListFor(lists, 'b')?.price_list_id).toBe('l4');
    expect(customerPriceListFor(lists, 'a')?.price_list_id).toBe('l2');
    expect(customerPriceListFor([], 'a')).toBeNull();
  });
});
