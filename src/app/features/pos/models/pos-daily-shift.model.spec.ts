import { shiftDifference } from './pos-daily-shift.model';

describe('diferencia del corte', () => {
  it('junta pesos y dólares en pesos', () => {
    expect(shiftDifference(-10, 1, 19.1).label).toContain('9.10');
    expect(shiftDifference(-10, 1, 19.1).label).toMatch(/^Sobra/);
    expect(shiftDifference(-20, 0, 19.1).label).toMatch(/^Falta/);
  });

  it('sin tipo de cambio no esconde los dólares', () => {
    expect(shiftDifference(0, 5, null).label).toContain('5.00');
  });
});
