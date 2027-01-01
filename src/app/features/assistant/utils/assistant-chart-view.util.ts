interface ChartInput {
  kind: 'columns' | 'bars';
  format: 'number' | 'money';
  points: Array<{ label: string; value: number; detail?: string }>;
}

export interface ChartBar {
  label: string;
  detail: string;
  value: number;
  text: string;
  /** Tamaño respecto al mayor, en %. */
  size: number;
  isMax: boolean;
  /** Etiqueta del eje: no todas caben. */
  showLabel: boolean;
}

const MAX_AXIS_LABELS = 6;

export function chartBars(chart: ChartInput): ChartBar[] {
  const max = Math.max(...chart.points.map((point) => point.value), 0);
  const step = chart.kind === 'columns' ? Math.ceil(chart.points.length / MAX_AXIS_LABELS) : 1;
  const maxIndex = chart.points.findIndex((point) => point.value === max);
  return chart.points.map((point, index) => ({
    label: point.label,
    detail: point.detail || point.label,
    value: point.value,
    text: formatChartValue(point.value, chart.format),
    size: max > 0 ? Math.max(0, (point.value / max) * 100) : 0,
    isMax: max > 0 && index === maxIndex,
    showLabel: index % step === 0,
  }));
}

export function formatChartValue(value: number, format: 'number' | 'money', compact = false): string {
  const prefix = format === 'money' ? '$' : '';
  if (compact && value >= 1_000_000) return `${prefix}${trim(value / 1_000_000)} M`;
  if (compact && value >= 10_000) return `${prefix}${trim(value / 1_000)} mil`;
  return prefix + value.toLocaleString('en-US', { maximumFractionDigits: format === 'money' && value < 1_000 ? 2 : 0 });
}

function trim(value: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: 1 });
}
