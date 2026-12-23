import { describe, expect, it } from 'vitest';
import { lineStatus, orderStatus, returningProducts } from './delivery-lines.util';

const stop = (lines: object[], extra = {}) => ({ delivery_status: 'partial', delivery_reason: null, lines, ...extra }) as any;

describe('delivery lines', () => {
  it('el resultado de la orden sale de sus productos', () => {
    const full = { ordered: 10, delivered: 10 };
    const half = { ordered: 10, delivered: 4 };
    const none = { ordered: 10, delivered: 0 };
    expect(lineStatus(half)).toBe('partial');
    expect(orderStatus([full, full])).toBe('delivered');
    expect(orderStatus([none, none])).toBe('not_delivered');
    expect(orderStatus([full, none])).toBe('partial');
    expect(orderStatus([half])).toBe('partial');
  });

  it('suma lo que regresa separando merma y sin contar lo que no venía', () => {
    const line = (reported_returned_quantity: number, reported_reason: string) => ({
      product_id: 'p', product_name: 'Fresa', uom_name: 'Canasta', reported_returned_quantity, reported_reason,
    });
    expect(
      returningProducts([
        stop([line(3, 'customer_rejected_good'), line(2, 'damaged')]),
        stop([line(1, 'missing'), line(1.5, 'other')]),
        stop([line(9, 'damaged')], { delivery_status: null }),
      ]),
    ).toEqual([{ key: 'p|Canasta', name: 'Fresa', uom: 'Canasta', good: 4.5, damaged: 2 }]);
  });
});
