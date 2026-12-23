import { Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { parseApiDateTime } from '../../../../core/utils/api-datetime.util';
import { PosDailyShiftDetail, formatPosMixed, formatPosMoney, formatPosUsd, parsePosMoney } from '../../models/pos-daily-shift.model';
import { buildShiftSalesGroups, filterShiftSales, shiftSalesCount } from '../../utils/shift-sales-groups.util';

/** De qué ventas sale el efectivo de la caja: ventas − salidas − parciales = hay en caja (sin fondo). */
@Component({
  selector: 'app-shift-sales-dialog',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './shift-sales-dialog.component.html',
  styleUrl: './shift-sales-dialog.component.scss',
})
export class ShiftSalesDialogComponent {
  private readonly shift = inject<PosDailyShiftDetail>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<ShiftSalesDialogComponent>);

  readonly X = X;
  readonly query = signal('');
  readonly count = shiftSalesCount(this.shift);
  private readonly allGroups = buildShiftSalesGroups(this.shift);
  readonly hasPartials = this.allGroups.some((group) => group.partial);
  readonly balance = this.allGroups.at(-1)?.balance ?? { mxn: 0, usd: 0 };
  readonly searching = computed(() => !!this.query().trim());
  /** Al buscar quedan solo las ventas que coinciden, sin salidas ni parciales. */
  readonly groups = computed(() => filterShiftSales(this.allGroups, this.query()));
  readonly found = computed(() => {
    const entries = this.groups().flatMap((group) => group.entries);
    return {
      count: entries.length,
      mxn: entries.reduce((sum, entry) => sum + parsePosMoney(entry.cash_mxn), 0),
      usd: entries.reduce((sum, entry) => sum + parsePosMoney(entry.cash_usd), 0),
    };
  });

  static open(dialog: MatDialog, shift: PosDailyShiftDetail): void {
    dialog.open(ShiftSalesDialogComponent, {
      width: '860px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      autoFocus: 'dialog',
      panelClass: 'pos-dialog-panel',
      data: shift,
    });
  }

  close(): void {
    this.dialogRef.close();
  }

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
