import { Component, Inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { PosDailyShiftDetail, formatPosMoney, formatPosUsd } from '../../models/pos-daily-shift.model';
import { CashCountComponent, CashCountValue } from '../cash-count/cash-count.component';
import { ShiftSalesListComponent } from '../shift-sales-list/shift-sales-list.component';
import { shiftSalesCount } from '../../utils/shift-sales-groups.util';

export interface PartialShiftDialogData {
  dailyShiftId: string;
  /** Corte abierto: para ver las ventas que suman lo que hay en caja. */
  shift?: PosDailyShiftDetail | null;
  /** Tipo de cambio de la tienda (USD → pesos). */
  usdRate?: number | null;
  /** Efectivo en caja sin el fondo, antes de este retiro. */
  balance?: { mxn: number; usd: number } | null;
}

export interface PartialShiftDialogResult {
  denominations: Array<{ currency: 'MXN' | 'USD'; denomination: number; bill_count: number }>;
  notes?: string;
}

/** Corte parcial: cuenta lo que se retira (billetes, monedas y centavos) y lo suma en pesos. */
@Component({
  selector: 'app-partial-shift-dialog',
  standalone: true,
  imports: [FormsModule, LucideAngularModule, CashCountComponent, ShiftSalesListComponent],
  templateUrl: './partial-shift-dialog.component.html',
  styleUrl: './partial-shift-dialog.component.scss',
})
export class PartialShiftDialogComponent {
  readonly X = X;
  readonly notes = signal('');
  readonly validationError = signal<string | null>(null);
  readonly count = signal<CashCountValue>({ mxn: 0, usd: 0, denominations: [] });

  readonly rate = computed(() => (Number(this.data?.usdRate ?? 0) > 0 ? Number(this.data.usdRate) : null));
  /** Total del retiro en pesos: MXN + USD × tipo de cambio (como el ticket). */
  readonly totalInMxn = computed(
    () => Math.round((this.count().mxn + this.count().usd * (this.rate() ?? 0)) * 100) / 100,
  );
  readonly balance = computed(() => this.data?.balance ?? null);
  readonly remaining = computed(() => {
    const balance = this.balance();
    return balance ? { mxn: cents(balance.mxn - this.count().mxn), usd: cents(balance.usd - this.count().usd) } : null;
  });
  /** Se avisa, pero no se bloquea: el efectivo contado es el que manda. */
  readonly exceeds = computed(() => (this.remaining()?.mxn ?? 0) < 0 || (this.remaining()?.usd ?? 0) < 0);
  /** La lista ocupa el lugar del conteo; lo contado no se pierde. */
  readonly showSales = signal(false);
  readonly salesCount = computed(() => shiftSalesCount(this.data.shift));

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: PartialShiftDialogData,
    private dialogRef: MatDialogRef<PartialShiftDialogComponent>,
  ) {}

  onCount(value: CashCountValue): void {
    this.count.set(value);
    this.validationError.set(null);
  }

  mxn(value: number): string {
    return formatPosMoney(value);
  }

  usd(value: number): string {
    return formatPosUsd(value);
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
    const denominations = this.count().denominations;
    if (!denominations.length) {
      this.validationError.set('Cuenta al menos un billete o moneda para registrar el retiro.');
      return;
    }
    this.dialogRef.close({
      denominations,
      notes: this.notes().trim() || undefined,
    } satisfies PartialShiftDialogResult);
  }
}

function cents(value: number): number {
  return Math.round(value * 100) / 100;
}
