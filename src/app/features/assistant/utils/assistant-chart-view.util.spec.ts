import { chartBars, formatChartValue } from './assistant-chart-view.util';

describe('assistant-chart-view.util', () => {
  it('mide contra el mayor y marca solo uno', () => {
    const bars = chartBars({ kind: 'bars', format: 'number', points: [{ label: 'A', value: 10 }, { label: 'B', value: 5 }, { label: 'C', value: 10 }] });
    expect(bars.map((b) => b.size)).toEqual([100, 50, 100]);
    expect(bars.map((b) => b.isMax)).toEqual([true, false, false]);
  });

  it('en 31 días no encima las etiquetas', () => {
    const points = Array.from({ length: 31 }, (_, i) => ({ label: `Dec ${i + 1}`, value: i }));
    expect(chartBars({ kind: 'columns', format: 'number', points }).filter((b) => b.showLabel).length).toBeLessThanOrEqual(6);
  });

  it('sin ventas no divide entre cero', () => {
    expect(chartBars({ kind: 'bars', format: 'number', points: [{ label: 'A', value: 0 }] })[0]).toMatchObject({ size: 0, isMax: false });
  });

  it('da formato a importes', () => {
    expect(formatChartValue(1768102.72, 'money')).toBe('$1,768,103');
    expect(formatChartValue(1768102.72, 'money', true)).toBe('$1.8 M');
    expect(formatChartValue(54.5, 'money')).toBe('$54.5');
    expect(formatChartValue(209, 'number', true)).toBe('209');
  });
});
