import { Component, computed, input } from '@angular/core';
import { parseApiDateTime } from '../../../../core/utils/api-datetime.util';
import { PosDailyShiftDetail, formatPosMixed, formatPosMoney, formatPosUsd, parsePosMoney } from '../../models/pos-daily-shift.model';
import { ShiftSalesGroup, buildShiftSalesGroups } from '../../utils/shift-sales-groups.util';

/** De qué ventas sale el efectivo de la caja: ventas − salidas − parciales = hay en caja (sin fondo). */
@Component({
  selector: 'app-shift-sales-list',
  standalone: true,
  templateUrl: './shift-sales-list.component.html',
  styleUrl: './shift-sales-list.component.scss',
})
export class ShiftSalesListComponent {
  readonly shift = input.required<PosDailyShiftDetail>();
  readonly groups = computed<ShiftSalesGroup[]>(() => buildShiftSalesGroups(this.shift()));
  readonly hasPartials = computed(() => this.groups().some((group) => group.partial));
  readonly balance = computed(() => this.groups().at(-1)?.balance ?? { mxn: 0, usd: 0 });

  mxn(value: unknown): string {
    return formatPosMoney(value);
  }

  /** Efectivo de un renglón: pesos, dólares o ambos; «—» si no entró efectivo. */
  cash(mxn: unknown, usd: unknown): string {
    const pesos = parsePosMoney(mxn);
    const dollars = parsePosMoney(usd);
    if (Math.abs(pesos) < 0.005) return Math.abs(dollars) < 0.005 ? '—' : formatPosUsd(dollars);
    return formatPosMixed(pesos, dollars);
  }

  total(value: { mxn: number; usd: number }): string {
    return formatPosMixed(value.mxn, value.usd);
  }

  time(value: string | undefined): string {
    const date = parseApiDateTime(value);
    return date ? date.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true }) : '';
  }
}
