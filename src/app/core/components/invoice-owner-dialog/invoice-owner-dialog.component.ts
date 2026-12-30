import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { Observable } from 'rxjs';
import type { InvoiceOwnerChoice, InvoiceOwnerMismatch } from './invoice-owner.model';

const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

/** Avisa que la factura es de otra persona y ofrece ponerla en su orden, dejarla aquí o cancelar. */
@Component({
  selector: 'app-invoice-owner-dialog',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './invoice-owner-dialog.component.html',
  styleUrl: './invoice-owner-dialog.component.scss',
})
export class InvoiceOwnerDialogComponent {
  readonly ref = inject(MatDialogRef<InvoiceOwnerDialogComponent, InvoiceOwnerChoice>);
  readonly data = inject<InvoiceOwnerMismatch>(MAT_DIALOG_DATA);
  readonly X = X;
  readonly order = this.data.kind === 'sale' ? 'orden' : 'compra';

  constructor() {
    this.ref.addPanelClass('acc-modal-panel');
  }

  money(value: number): string {
    return money.format(value);
  }

  day(date: string): string {
    return formatDate(date, 'MMM d yy', 'en-US');
  }
}

export function openInvoiceOwnerDialog(dialog: MatDialog, data: InvoiceOwnerMismatch): Observable<InvoiceOwnerChoice | undefined> {
  return dialog
    .open<InvoiceOwnerDialogComponent, InvoiceOwnerMismatch, InvoiceOwnerChoice>(InvoiceOwnerDialogComponent, {
      width: '560px',
      maxWidth: '95vw',
      autoFocus: false,
      data,
    })
    .afterClosed();
}
