import { Component, Inject, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { formatPosMoney } from '../../models/pos-daily-shift.model';

export interface CashOutflowDialogData {
  /** Saldo de caja (sin fondo) para avisar si la salida es mayor. */
  balanceMxn: number;
  balanceUsd: number;
}

export interface CashOutflowDialogResult {
  currency: 'MXN' | 'USD';
  amount: number;
  reason: 'expense' | 'voucher';
  comment: string;
}

/** Salida de dinero de la caja: monto, Gasto o Vale y comentario. Sin autorización. */
@Component({
  selector: 'app-cash-outflow-dialog',
  standalone: true,
  imports: [FormsModule, LucideAngularModule],
  templateUrl: './cash-outflow-dialog.component.html',
  styleUrl: './cash-outflow-dialog.component.scss',
})
export class CashOutflowDialogComponent {
  readonly X = X;
  readonly currency = signal<'MXN' | 'USD'>('MXN');
  readonly reason = signal<'expense' | 'voucher'>('expense');
  readonly amountRaw = signal('');
  readonly comment = signal('');
  readonly error = signal<string | null>(null);

  readonly amount = computed(() => {
    const value = Number(String(this.amountRaw()).replace(/[^0-9.]/g, ''));
    return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  });
  readonly overBalance = computed(() => {
    const balance = this.currency() === 'USD' ? this.data.balanceUsd : this.data.balanceMxn;
    return this.amount() > 0 && this.amount() > balance + 0.004;
  });

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: CashOutflowDialogData,
    private dialogRef: MatDialogRef<CashOutflowDialogComponent, CashOutflowDialogResult>,
  ) {}

  formatBalance(): string {
    return this.currency() === 'USD'
      ? `USD ${this.data.balanceUsd.toFixed(2)}`
      : formatPosMoney(this.data.balanceMxn);
  }

  cancel(): void {
    this.dialogRef.close();
  }

  confirm(): void {
    if (this.amount() <= 0) {
      this.error.set('Escribe el monto que sale de caja.');
      return;
    }
    const comment = this.comment().trim();
    if (comment.length < 3) {
      this.error.set('Escribe un comentario (para qué fue el dinero).');
      return;
    }
    this.dialogRef.close({ currency: this.currency(), amount: this.amount(), reason: this.reason(), comment });
  }
}
