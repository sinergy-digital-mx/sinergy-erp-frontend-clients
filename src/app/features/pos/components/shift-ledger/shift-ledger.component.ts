import { Component, computed, input } from '@angular/core';
import {
  PosCashMovement,
  PosDailyShiftDetail,
  PosDailyShiftPartial,
  PosLedgerSegment,
  formatPosMixed,
  formatPosMoney,
  formatPosUsd,
  parsePosMoney,
} from '../../models/pos-daily-shift.model';
import { parseApiDateTime } from '../../../../core/utils/api-datetime.util';

const MOVEMENT_TONE: Record<string, string> = {
  opening: 'neutral',
  sale: 'good',
  abono: 'info',
  advance: 'info',
  outflow: 'warn',
  partial: 'bad',
  closing: 'neutral',
};

/**
 * Corte de caja: resumen (fondo aparte, saldo sin fondo), cada parcial con sus órdenes,
 * salidas de dinero, abonos a crédito y todos los movimientos en orden de hora.
 * Se usa en "Detalle del corte" y en Contabilidad · Caja del día.
 */
@Component({
  selector: 'app-shift-ledger',
  standalone: true,
  templateUrl: './shift-ledger.component.html',
  styleUrl: './shift-ledger.component.scss',
})
export class ShiftLedgerComponent {
  readonly shift = input.required<PosDailyShiftDetail>();
  /** `full`: resumen + parciales + salidas + abonos + movimientos. `movements`: resumen + movimientos. */
  readonly mode = input<'full' | 'movements'>('full');

  readonly rate = computed(() => {
    const value = Number(this.shift().usd_exchange_rate ?? 0);
    return value > 0 ? value : null;
  });
  readonly balance = computed(() => this.shift().cash_balance ?? null);
  readonly fund = computed(() => ({
    mxn: parsePosMoney(this.shift().opening_cash_mxn),
    usd: parsePosMoney(this.shift().opening_cash_usd),
  }));
  readonly drawer = computed(() => this.shift().cash_drawer ?? null);
  readonly closing = computed(() => this.shift().closing_summary ?? null);
  readonly movements = computed(() => this.shift().movements ?? []);
  readonly partials = computed(() =>
    [...(this.shift().partial_shifts ?? [])].sort(
      (a, b) => Number(a.partial_number ?? 0) - Number(b.partial_number ?? 0),
    ),
  );
  readonly pendingSegment = computed(() => this.segment(null));

  segment(partialNumber: number | null): PosLedgerSegment | null {
    return this.shift().segments?.find((item) => item.partial_number === partialNumber) ?? null;
  }

  partialNumber(partial: PosDailyShiftPartial, index: number): number {
    return Number(partial.partial_number ?? index + 1);
  }

  money(value: unknown): string {
    return formatPosMoney(value);
  }

  usd(value: unknown): string {
    return formatPosUsd(value);
  }

  mixed(mxn: unknown, usd: unknown): string {
    return formatPosMixed(mxn, usd);
  }

  /** MXN + USD × tipo de cambio. */
  inMxn(mxn: unknown, usd: unknown): number {
    return parsePosMoney(mxn) + parsePosMoney(usd) * (this.rate() ?? 0);
  }

  time(value: string | null | undefined): string {
    const date = parseApiDateTime(value);
    return date
      ? date.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true })
      : '—';
  }

  tone(movement: PosCashMovement): string {
    return MOVEMENT_TONE[movement.kind] ?? 'neutral';
  }

  entryLabel(kind: string): string {
    return kind === 'abono' ? 'Abono' : kind === 'advance' ? 'Anticipo' : 'Cobro';
  }

  signed(value: number, currency: 'MXN' | 'USD'): string {
    if (Math.abs(value) < 0.005) {
      return '—';
    }
    const text = currency === 'USD' ? formatPosUsd(Math.abs(value)) : formatPosMoney(Math.abs(value));
    return value < 0 ? `− ${text}` : text;
  }

  /** Apertura y cierre son conteos: no suman ni restan al saldo. */
  isCount(movement: PosCashMovement): boolean {
    return movement.kind === 'opening' || movement.kind === 'closing';
  }

  differenceTone(value: unknown): string {
    const diff = parsePosMoney(value);
    return diff > 0.009 ? 'info' : diff < -0.009 ? 'bad' : 'good';
  }

  differenceLabel(value: unknown): string {
    const diff = parsePosMoney(value);
    if (diff > 0.009) return `Sobrante ${formatPosMoney(diff)}`;
    if (diff < -0.009) return `Faltante ${formatPosMoney(Math.abs(diff))}`;
    return 'Cuadra';
  }
}
