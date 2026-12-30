import { findUomByText } from './uom-match.util';

describe('findUomByText', () => {
  const uoms = [{ uom_name: 'Mazo' }, { uom_name: 'Kilo' }, { uom_name: 'Caja 12 kg' }, { uom_name: 'Galón' }];

  it('reconoce abreviaturas, plurales y acentos', () => {
    expect(findUomByText(uoms, 'KGS')?.uom_name).toBe('Kilo');
    expect(findUomByText(uoms, 'manojos')?.uom_name).toBe('Mazo');
    expect(findUomByText(uoms, 'galones')?.uom_name).toBe('Galón');
    expect(findUomByText(uoms, 'caja 12 kg')?.uom_name).toBe('Caja 12 kg');
  });

  it('no adivina si el producto no tiene esa unidad', () => {
    expect(findUomByText(uoms, 'caja')).toBeUndefined();
    expect(findUomByText(uoms, '')).toBeUndefined();
    expect(findUomByText(null, 'kg')).toBeUndefined();
  });
});
