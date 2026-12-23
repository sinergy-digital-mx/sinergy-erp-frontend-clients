import { Component, Inject, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { PosDailyShiftDetail, formatPosMoney, formatPosUsd } from '../../models/pos-daily-shift.model';
import { CashCountComponent, CashCountValue } from '../cash-count/cash-count.component';
import { CashBalanceTableComponent } from '../cash-balance-table/cash-balance-table.component';
import { ShiftSalesListComponent } from '../shift-sales-list/shift-sales-list.component';
import { shiftSalesCount } from '../../utils/shift-sales-groups.util';

export interface CloseDailyShiftDialogData {
  /** Corte que se cierra: para ver las ventas que suman lo que hay en caja. */
  shift?: PosDailyShiftDetail | null;
  shiftDate: string;
  branchLabel: string;
  openingCashMxn: number;
  openingCashUsd: number;
  collectedCashMxn: number;
  collectedCashUsd: number;
  /** Efectivo de facturas de anticipo ya incluido en `collectedCashMxn`. */
  advanceCashMxn?: number;
  collectedTransferMxn: number;
  collectedCardMxn: number;
  collectedCheckMxn: number;
  collectedCheckUsd?: number;
  collectedCreditMxn: number;
  removedMxn: number;
  removedUsd: number;
  /** Salidas de dinero (Gasto / Vale). */
  outflowMxn?: number;
  outflowUsd?: number;
  /** Tipo de cambio del día para el total en pesos. */
  usdRate?: number | null;
  expectedCashMxn?: number;
  expectedCashUsd?: number;
  partialCount: number;
  pendingCount: number;
  isHistorical?: boolean;
}

export interface CloseDailyShiftDialogResult {
  notes?: string;
  closing_cash_mxn: number;
  closing_cash_usd: number;
  denominations: Array<{ currency: 'MXN' | 'USD'; denomination: number; bill_count: number }>;
}

/**
 * Cerrar corte: se cuenta todo lo que hay en la caja (con el fondo) y la tabla compara,
 * en pesos y en dólares, lo que debe haber contra lo contado y lo que se entrega.
 */
@Component({
  selector: 'app-close-daily-shift-dialog',
  standalone: true,
  imports: [FormsModule, LucideAngularModule, CashCountComponent, CashBalanceTableComponent, ShiftSalesListComponent],
  templateUrl: './close-daily-shift-dialog.component.html',
  styleUrl: './close-daily-shift-dialog.component.scss',
})
export class CloseDailyShiftDialogComponent {
  readonly X = X;
  readonly notes = signal('');
  readonly count = signal<CashCountValue>({ mxn: 0, usd: 0, denominations: [] });
  /** Sin contar nada todavía no hay resultado: así no sale un faltante falso. */
  readonly counted = computed(() =>
    this.count().denominations.length ? { mxn: this.count().mxn, usd: this.count().usd } : null,
  );
  readonly hasOutside = computed(
    () =>
      this.data.collectedTransferMxn > 0 ||
      this.data.collectedCardMxn > 0 ||
      this.data.collectedCheckMxn > 0 ||
      (this.data.collectedCheckUsd ?? 0) > 0 ||
      this.data.collectedCreditMxn > 0,
  );

  /** La lista ocupa el lugar del conteo; lo contado no se pierde. */
  readonly showSales = signal(false);
  readonly salesCount = computed(() => shiftSalesCount(this.data.shift));

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: CloseDailyShiftDialogData,
    private dialogRef: MatDialogRef<CloseDailyShiftDialogComponent, CloseDailyShiftDialogResult>,
  ) {}

  mxn(value: number): string {
    return formatPosMoney(value);
  }

  checkLabel(): string {
    const usd = this.data.collectedCheckUsd ?? 0;
    return usd > 0.009
      ? `${formatPosMoney(this.data.collectedCheckMxn)} + ${formatPosUsd(usd)}`
      : formatPosMoney(this.data.collectedCheckMxn);
  }

  toggleSales(section: HTMLElement): void {
    this.showSales.update((open) => !open);
    // En celular la lista queda arriba del botón: se sube a verla.
    section.scrollIntoView({ block: 'start' });
  }

  cancel(): void {
    this.dialogRef.close();
  }

  confirm(): void {
    this.dialogRef.close({
      notes: this.notes().trim() || undefined,
      closing_cash_mxn: this.count().mxn,
      closing_cash_usd: this.count().usd,
      denominations: this.count().denominations,
    });
  }
}
