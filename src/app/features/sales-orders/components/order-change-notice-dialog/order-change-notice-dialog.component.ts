import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { SalesOrderService } from '../../services/sales-order.service';

export interface OrderChangeNoticeDialogData {
  folio: string;
  /** Lo que cambió, en frases cortas. */
  changes: string[];
  /** Último grupo usado: se propone, se puede cambiar. */
  group: { id: string; name: string } | null;
}

/** `group: null` = guardar sin avisar. Sin resultado = seguir editando. */
export interface OrderChangeNoticeDialogResult {
  group: { id: string; name: string } | null;
}

/** La orden ya está en Mesa de Control: confirma los cambios y a qué grupo de WhatsApp avisar. */
@Component({
  selector: 'app-order-change-notice-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './order-change-notice-dialog.component.html',
  styleUrl: './order-change-notice-dialog.component.scss',
})
export class OrderChangeNoticeDialogComponent {
  readonly data = inject<OrderChangeNoticeDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<OrderChangeNoticeDialogComponent, OrderChangeNoticeDialogResult>);
  private readonly salesOrders = inject(SalesOrderService);

  readonly notify = signal(true);
  readonly groupId = signal(this.data.group?.id ?? '');
  readonly groups = signal<{ id: string; name: string }[]>(this.data.group ? [this.data.group] : []);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    this.salesOrders.getNoticeGroups().subscribe({
      next: (page) => {
        const rows = page.data ?? [];
        this.groups.set(rows);
        // El grupo guardado ya no existe: hay que elegir otro.
        if (this.groupId() && !rows.some((row) => row.id === this.groupId())) this.groupId.set('');
        this.loading.set(false);
      },
      error: (error) => {
        const message = resolveHttpErrorMessage(error, 'No se pudieron cargar los grupos de WhatsApp');
        this.error.set(/[.!?]$/.test(message) ? message : `${message}.`);
        // Sin WhatsApp no se detiene el cambio: queda listo para guardar sin avisar.
        this.notify.set(false);
        this.loading.set(false);
      },
    });
  }

  save(): void {
    if (!this.notify()) {
      this.ref.close({ group: null });
      return;
    }
    const group = this.groups().find((row) => row.id === this.groupId());
    if (group) this.ref.close({ group: { id: group.id, name: group.name } });
  }

  close(): void {
    this.ref.close();
  }
}
