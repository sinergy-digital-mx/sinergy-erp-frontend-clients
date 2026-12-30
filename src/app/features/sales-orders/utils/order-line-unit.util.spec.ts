import { describe, expect, it } from 'vitest';
import { isOtherUnit, resolveOrderUnit } from './order-line-unit.util';

const kilo = { name: 'Kilo', in_list: true };
const piece = { name: 'Pieza', in_list: false };

describe('resolveOrderUnit', () => {
  it('manda la lista del cliente aunque el documento diga otra', () => {
    expect(resolveOrderUnit('pza', [kilo, piece])).toBe('Kilo');
    expect(resolveOrderUnit(null, [kilo, piece])).toBe('Kilo');
  });

  it('con varias unidades en su lista respeta la pedida', () => {
    expect(resolveOrderUnit('piezas', [kilo, { ...piece, in_list: true }])).toBe('Pieza');
    expect(resolveOrderUnit('caja', [kilo, { ...piece, in_list: true }])).toBe('Kilo');
  });

  it('sin precio en su lista usa la pedida si existe, o la base', () => {
    const units = [{ ...kilo, in_list: false }, piece];
    expect(resolveOrderUnit('pz', units)).toBe('Pieza');
    expect(resolveOrderUnit('caja', units)).toBe('Kilo');
    expect(resolveOrderUnit('caja', undefined)).toBe('caja');
  });

  it('avisa solo si de verdad es otra unidad', () => {
    expect(isOtherUnit('kgs', 'Kilo')).toBe(false);
    expect(isOtherUnit('pza', 'Kilo')).toBe(true);
    expect(isOtherUnit(null, 'Kilo')).toBe(false);
  });
});
