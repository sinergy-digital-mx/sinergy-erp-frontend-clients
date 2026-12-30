import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { PAYMENT_METHODS } from '../../config/labels.config';
import type { PayableItem, PayableVendor } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import type { LedgerContextService } from '../../services/ledger-context.service';
import { formatDay, formatMoney } from '../../utils/ledger-format.util';
import { parseClaim } from '../../utils/parse-claim.util';
import { readBlobError } from '../../utils/read-blob-error.util';

/** Estado de cuenta de un proveedor y comparación con lo que él dice que se le debe. */
@Component({
  selector: 'app-payable-vendor-dialog',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './payable-vendor-dialog.component.html',
  styleUrl: './payable-vendor-dialog.component.scss',
})
export class PayableVendorDialogComponent {
  private readonly api = inject(GeneralLedgerService);
  readonly ref = inject(MatDialogRef<PayableVendorDialogComponent>);
  readonly data = inject<{ context: LedgerContextService; vendor: PayableVendor }>(MAT_DIALOG_DATA);

  readonly X = X;
  readonly vendor = this.data.vendor;
  readonly methods = PAYMENT_METHODS;
  readonly formatDay = formatDay;
  readonly formatMoney = formatMoney;
  readonly busy = signal(false);
  /** Lo que el proveedor dice que se le debe. */
  readonly claim = signal('');
  readonly difference = computed(() => {
    const claim = parseClaim(this.claim());
    return claim === null ? null : Math.round((claim - this.vendor.pending) * 100) / 100;
  });

  constructor() {
    this.ref.addPanelClass('acc-modal-panel');
  }

  amount(item: PayableItem, value: number): string {
    return item.currency === 'MXN' ? formatMoney(value) : `${formatMoney(value)} ${item.currency}`;
  }

  excel(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api.payablesExcel(this.data.context.fiscalId(), this.vendor.key).subscribe({
      next: () => this.busy.set(false),
      error: async (error) => {
        this.busy.set(false);
        this.data.context.showError(await readBlobError(error), 'No se pudo descargar el estado de cuenta');
      },
    });
  }
}
