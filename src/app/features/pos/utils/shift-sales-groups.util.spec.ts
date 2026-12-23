import { describe, expect, it } from 'vitest';
import { PosDailyShiftDetail } from '../models/pos-daily-shift.model';
import { buildShiftSalesGroups, filterShiftSales, shiftSalesCount } from './shift-sales-groups.util';

const sale = (cash_mxn: number, cash_usd = 0) => ({ kind: 'sale', folio: 'OV', total_mxn: 100, cash_mxn, cash_usd });
const shift = {
  partial_shifts: [{ partial_number: 1, total_mxn: 3000, total_usd: 0 }],
  segments: [
    { partial_number: 1, entries: [sale(4018.13), sale(0, 54.79), sale(600)], outflows: [{ currency: 'MXN', amount: 350 }] },
    { partial_number: null, entries: [sale(1526.56), sale(0), sale(768.66)], outflows: [{ currency: 'MXN', amount: 200 }] },
  ],
} as unknown as PosDailyShiftDetail;

describe('ventas del corte por parcial', () => {
  it('ventas − salidas − parciales = lo que hay en caja', () => {
    const groups = buildShiftSalesGroups(shift);
    expect(groups[0].balance).toEqual({ mxn: 1268.13, usd: 54.79 });
    expect(groups[1].balance).toEqual({ mxn: 3363.35, usd: 54.79 });
    expect(shiftSalesCount(shift)).toBe(6);
  });

  it('busca sin acentos y deja fuera salidas y parciales', () => {
    const groups = buildShiftSalesGroups({
      segments: [
        { partial_number: 1, outflows: [{ currency: 'MXN', amount: 5 }], entries: [{ ...sale(10), folio: 'OSV-1', customer_name: 'José Peña' }, sale(20)] },
        { partial_number: null, outflows: [], entries: [sale(30)] },
      ],
    } as unknown as PosDailyShiftDetail);
    const found = filterShiftSales(groups, ' jose pena ');
    expect(found).toHaveLength(1);
    expect(found[0].entries.map((entry) => entry.folio)).toEqual(['OSV-1']);
    expect(found[0].outflows).toEqual([]);
    expect(filterShiftSales(groups, '')).toBe(groups);
  });

  it('corte sin movimientos', () => {
    expect(buildShiftSalesGroups({} as PosDailyShiftDetail)).toEqual([]);
    expect(shiftSalesCount(null)).toBe(0);
  });
});
