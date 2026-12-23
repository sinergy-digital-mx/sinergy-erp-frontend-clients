import { describe, expect, it } from 'vitest';
import type { StatementLine } from '../models/general-ledger.model';
import { formatWhole, monthsWithData, movePeriod, percentOf, periodLabel } from './ledger-format.util';

const line = (months: Record<number, number>): StatementLine => ({
  key: 'x',
  kind: 'section',
  label: 'x',
  months: Array.from({ length: 12 }, (_, index) => months[index] ?? 0),
});

describe('ledger-format', () => {
  it('pone los negativos entre paréntesis y el cero como raya', () => {
    expect(formatWhole(-1234.4)).toBe('(1,234)');
    expect(formatWhole(0.2)).toBe('—');
  });

  it('cambia de mes cruzando el año', () => {
    expect(movePeriod('2026-12', 1)).toBe('2027-01');
    expect(movePeriod('2026-01', -1)).toBe('2025-12');
    expect(periodLabel('2026-08')).toBe('Agosto 2026');
  });

  it('muestra los meses entre el primero y el último con importes', () => {
    expect(monthsWithData([line({ 8: 10 }), line({ 11: 5 })], 0)).toEqual([8, 9, 10, 11]);
    expect(monthsWithData([line({})], 4)).toEqual([4]);
  });

  it('no divide entre cero', () => {
    expect(percentOf(10, 0)).toBe('—');
    expect(percentOf(25, 100)).toBe('25.0%');
  });
});
