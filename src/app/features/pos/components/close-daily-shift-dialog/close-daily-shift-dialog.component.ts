import { Component, Inject, computed, signal, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { PosDailyShiftDetail, formatPosMixed, formatPosMoney, formatPosUsd } from '../../models/pos-daily-shift.model';
import { CashCountComponent, CashCountValue } from '../cash-count/cash-count.component';
import { CashBalanceTableComponent } from '../cash-balance-table/cash-balance-table.component';
import { ShiftSalesDialogComponent } from '../shift-sales-dialog/shift-sales-dialog.component';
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
  /** El conteo no trae el fondo: el servidor lo suma a lo que queda en la caja. */
  count_excludes_fund: true;
}

/**
 * Cerrar corte: se cuenta solo lo que se entrega; el fondo se queda en la caja y no se cuenta.
 * La tabla compara, en pesos y en dólares, el saldo contra lo contado.
 */
@Component({
  selector: 'app-close-daily-shift-dialog',
  standalone: true,
  imports: [FormsModule, LucideAngularModule, CashCountComponent, CashBalanceTableComponent],
  templateUrl: './close-daily-shift-dialog.component.html',
  styleUrl: './close-daily-shift-dialog.component.scss',
})
export class CloseDailyShiftDialogComponent {
  readonly X = X;
  readonly notes = signal('');
  readonly count = signal<CashCountValue>({ mxn: 0, usd: 0, denominations: [] });
  /** Sin efectivo que entregar (no hubo ventas o todo se retiró) contar $0 ya cuadra. */
  readonly nothingToDeliver = computed(() => {
    const d = this.data;
    const mxn = d.collectedCashMxn - d.removedMxn - (d.outflowMxn ?? 0);
    const usd = d.collectedCashUsd - d.removedUsd - (d.outflowUsd ?? 0);
    return Math.abs(mxn) < 0.005 && Math.abs(usd) < 0.005;
  });
  /** Sin contar nada todavía no hay resultado: así no sale un faltante falso. */
  readonly counted = computed(() =>
    this.count().denominations.length || this.nothingToDeliver() ? { mxn: this.count().mxn, usd: this.count().usd } : null,
  );
  /** Cobros que no son efectivo, solo los que tuvieron importe. */
  readonly outside = computed(() =>
    [
      { label: 'Transferencia', value: this.data.collectedTransferMxn, amount: this.mxn(this.data.collectedTransferMxn) },
      { label: 'Tarjeta', value: this.data.collectedCardMxn, amount: this.mxn(this.data.collectedCardMxn) },
      { label: 'Cheque', value: this.data.collectedCheckMxn + (this.data.collectedCheckUsd ?? 0), amount: this.checkLabel() },
      { label: 'Crédito', value: this.data.collectedCreditMxn, amount: this.mxn(this.data.collectedCreditMxn) },
    ].filter((item) => item.value > 0),
  );

  private readonly dialog = inject(MatDialog);
  readonly salesCount = computed(() => shiftSalesCount(this.data.shift));

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: CloseDailyShiftDialogData,
    private dialogRef: MatDialogRef<CloseDailyShiftDialogComponent, CloseDailyShiftDialogResult>,
  ) {}

  mxn(value: number): string {
    return formatPosMoney(value);
  }

  get fundLabel(): string {
    return formatPosMixed(this.data.openingCashMxn, this.data.openingCashUsd);
  }

  checkLabel(): string {
    const usd = this.data.collectedCheckUsd ?? 0;
    return usd > 0.009
      ? `${formatPosMoney(this.data.collectedCheckMxn)} + ${formatPosUsd(usd)}`
      : formatPosMoney(this.data.collectedCheckMxn);
  }

  /** Se abre encima: lo contado se queda como está. */
  openSales(): void {
    if (this.data.shift) ShiftSalesDialogComponent.open(this.dialog, this.data.shift);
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
      count_excludes_fund: true,
    });
  }
}
