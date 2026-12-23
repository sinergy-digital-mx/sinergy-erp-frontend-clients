import { formatDate } from '@angular/common';
import type { StatementLine } from '../models/general-ledger.model';

const MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];
const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const whole = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 });

export const formatMoney = (value: number): string => money.format(value || 0);

/** Pesos sin centavos; los negativos entre paréntesis, como en un estado financiero. */
export function formatWhole(value: number): string {
  const rounded = Math.round(value);
  if (!rounded) return '—';
  return rounded < 0 ? `(${whole.format(-rounded)})` : whole.format(rounded);
}

const cents = new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Importe con centavos y sin símbolo, para reportes que deben cuadrar al centavo. */
export function formatAmount(value: number): string {
  if (!value) return '—';
  return value < 0 ? `(${cents.format(-value)})` : cents.format(value);
}

export const formatDay = (date: string): string => formatDate(date, 'MMM d yy', 'en-US');
export const monthName = (index: number): string => MONTHS[index];
export const periodLabel = (period: string): string => `${MONTHS[Number(period.slice(5)) - 1]} ${period.slice(0, 4)}`;

export function movePeriod(period: string, months: number): string {
  const [year, month] = period.split('-').map(Number);
  const date = new Date(year, month - 1 + months, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export const currentPeriod = (): string => formatDate(new Date(), 'yyyy-MM', 'en-US');

export const sum = (values: number[]): number =>
  Math.round(values.reduce((total, value) => total + value, 0) * 100) / 100;

export function percentOf(value: number, base: number): string {
  return base ? `${((value / base) * 100).toFixed(1)}%` : '—';
}

/** Primer y último mes con importes (0 a 11). Sin movimientos: solo el mes indicado. */
export function monthsWithData(lines: StatementLine[], fallback: number): number[] {
  const used = Array.from({ length: 12 }, (_, month) => month).filter((month) =>
    lines.some((line) => line.months[month]),
  );
  if (!used.length) return [fallback];
  return Array.from({ length: used[used.length - 1] - used[0] + 1 }, (_, index) => used[0] + index);
}

/** Ejemplo de concepto con los datos que se sustituyen al generar. */
export function previewConcept(template: string): string {
  const today = formatDay(formatDate(new Date(), 'yyyy-MM-dd', 'en-US'));
  return template
    .replace(/\{fecha\}/g, today)
    .replace(/\{vencimiento\}/g, today)
    .replace(/\{nombre\}/g, 'Importadora del Norte')
    .replace(/\{folio\}/g, 'ODC-000082')
    .toUpperCase();
}
