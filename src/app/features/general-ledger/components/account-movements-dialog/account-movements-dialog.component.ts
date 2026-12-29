import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { TermInfoComponent } from '../term-info/term-info.component';
import { ENTRY_TYPES } from '../../config/labels.config';
import type { AccountMovement, AccountMovements } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import type { LedgerContextService } from '../../services/ledger-context.service';
import { formatDay, formatMoney, monthName } from '../../utils/ledger-format.util';
import { EntryDetailDialogComponent } from '../entry-detail-dialog/entry-detail-dialog.component';

export interface AccountMovementsData {
  context: LedgerContextService;
  accountId: string;
  year: number;
  fromMonth: number;
  toMonth: number;
  drafts: boolean;
}

/** Auxiliar: movimientos de una cuenta y sus subcuentas, con su saldo. Cada uno abre su póliza. */
@Component({
  selector: 'app-account-movements-dialog',
  imports: [LucideAngularModule, SpinnerComponent, TermInfoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './account-movements-dialog.component.html',
  styleUrl: './account-movements-dialog.component.scss',
})
export class AccountMovementsDialogComponent {
  private readonly dialog = inject(MatDialog);
  private readonly dialogRef = inject(MatDialogRef<AccountMovementsDialogComponent>);
  readonly data = inject<AccountMovementsData>(MAT_DIALOG_DATA);

  readonly X = X;
  readonly types = ENTRY_TYPES;
  readonly formatDay = formatDay;
  readonly formatMoney = formatMoney;
  readonly result = signal<AccountMovements | null>(null);
  readonly period =
    this.data.fromMonth === this.data.toMonth
      ? `${monthName(this.data.fromMonth - 1)} ${this.data.year}`
      : `${monthName(this.data.fromMonth - 1)} a ${monthName(this.data.toMonth - 1)} ${this.data.year}`;

  constructor() {
    this.dialogRef.addPanelClass('acc-modal-panel');
    inject(GeneralLedgerService)
      .movements(this.data.context.fiscalId(), this.data.accountId, {
        year: this.data.year,
        from_month: this.data.fromMonth,
        to_month: this.data.toMonth,
        drafts: this.data.drafts ? '1' : '0',
      })
      .subscribe({
        next: (result) => this.result.set(result),
        error: (error) => {
          this.data.context.showError(error, 'No se pudieron cargar los movimientos');
          this.close();
        },
      });
  }

  /** Solo consulta: los cambios se hacen desde Pólizas. */
  openEntry(row: AccountMovement): void {
    this.dialog.open(EntryDetailDialogComponent, {
      width: '1080px',
      maxWidth: '95vw',
      autoFocus: false,
      data: { id: row.entry_id, context: this.data.context, closed: true },
    });
  }

  close(): void {
    this.dialogRef.close();
  }
}
