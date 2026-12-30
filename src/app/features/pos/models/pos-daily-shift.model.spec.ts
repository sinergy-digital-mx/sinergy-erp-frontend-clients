import {
  PosDailyShiftDetail,
  shiftCollectedTotals, shiftDifference } from './pos-daily-shift.model';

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

describe('shiftCollectedTotals', () => {
  const entry = (kind: string, total_mxn: number) => ({ kind, total_mxn });

  it('suma ventas y anticipos y resta lo vendido a crédito', () => {
    const shift = {
      segments: [{ entries: [entry('sale', 1000), entry('advance', 500)] }, { entries: [entry('sale', 250)] }],
      cash_drawer: { collected_credit_mxn: 250 },
    } as unknown as PosDailyShiftDetail;
    expect(shiftCollectedTotals(shift)).toEqual({ salesCount: 2, sales: 1250, advances: 500, credit: 250, total: 1500 });
  });

  it('sin corte todo es cero', () => {
    expect(shiftCollectedTotals(null).total).toBe(0);
  });
});
