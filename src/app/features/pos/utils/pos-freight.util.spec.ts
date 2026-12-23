import { POSCartItem } from '../models/pos.model';
import { PosFreightConfig, freightPriceFor, hasUnpricedFreight, withFreightLines } from './pos-freight.util';

const config: PosFreightConfig = {
  service: { product_id: 's', product_uom_id: 'su', uom_id: 'u', uom_name: 'Servicio', name: 'Flete', sku: 'FLETE' },
  lists: [{
    id: 'L', name: 'Cubiertas', product_ids: ['a', 'b'],
    tiers: [{ pieces: 1, price: 1358.93 }, { pieces: 2, price: 1066.27 }, { pieces: 3, price: 937.68 }, { pieces: 5, price: 845.69 }],
  }],
};
const item = (extra: Partial<POSCartItem>): POSCartItem => ({
  product_id: 'a', product_name: 'A', product_sku: 'A', product_uom_id: 'x', uom_id: 'x', uom_name: 'Pie',
  quantity: 1, unit_price: 100, iva_percentage: 8, ieps_percentage: 0, subtotal: 0, line_gross_subtotal: 0,
  line_discount_amount: 0, iva_amount: 0, ieps_amount: 0, line_total: 0, ...extra,
});

describe('flete del punto de venta', () => {
  it('después del último escalón cobra el último precio', () => {
    expect(freightPriceFor(config.lists[0].tiers, 12)).toBe(845.69);
  });

  it('suma piezas de productos distintos y cobra el total con IVA de la tabla', () => {
    const cart = withFreightLines([
      item({ quantity: 16, measure: 8, freight_list_id: 'L' }),
      item({ product_id: 'b', quantity: 36, measure: 12, freight_list_id: 'L' }),
      item({ product_id: 'c' }),
    ], config);
    const freight = cart[3];
    expect(cart.length).toBe(4);
    expect(freight.quantity).toBe(5);
    expect(Math.round(freight.unit_price * freight.quantity * 1.08 * 100) / 100).toBe(4228.45);
  });

  it('con IVA 16% el total de la tabla no cambia', () => {
    const freight = withFreightLines([item({ quantity: 2, iva_percentage: 16, freight_list_id: 'L' })], config)[1];
    expect(Math.round(freight.unit_price * 2 * 1.16 * 100) / 100).toBe(2132.54);
  });

  it('quita el renglón cuando ningún producto lleva flete', () => {
    const cart = withFreightLines([item({ freight_list_id: 'L' })], config);
    expect(withFreightLines(cart.map((line) => (line.is_freight ? line : { ...line, freight_list_id: null })), config).length).toBe(1);
  });

  it('respeta el flete pactado si no cambian las piezas y lo recalcula si cambian', () => {
    const agreed = withFreightLines([item({ quantity: 2, freight_list_id: 'L' })], config)
      .map((line) => (line.is_freight ? { ...line, freight_gross: 900 } : line));
    expect(withFreightLines(agreed, config)[1].freight_gross).toBe(900);
    const more = agreed.map((line) => (line.is_freight ? line : { ...line, quantity: 3 }));
    expect(withFreightLines(more, config)[1].freight_gross).toBe(937.68);
  });

  it('avisa si el flete no se pudo calcular', () => {
    expect(hasUnpricedFreight(withFreightLines([item({ freight_list_id: 'L' })], { service: null, lists: [] }))).toBe(true);
  });
});
