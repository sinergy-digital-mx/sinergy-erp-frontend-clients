import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { AuthService } from '../../../../core/services/auth.service';
import { openCreditNoteDialog } from '../../../accounting/components/credit-note-dialog/credit-note-dialog.component';
import { ELECTRONIC_INVOICING_PERMISSIONS } from '../../config/electronic-invoicing-permissions.config';
import { ToastService } from '../../../../core/services/toast.service';
import { DELIVERY_REASON_SHORT } from '../../../logistics/models/delivery.model';
import { SalesOrderDeliveries, SalesOrderDelivery, SalesOrderDeliveryLine } from '../../models/sales-order.model';
import { SalesOrderService } from '../../services/sales-order.service';

const RESULT: Record<string, { label: string; tone: string }> = {
  delivered: { label: 'Entregada', tone: 'good' },
  partial: { label: 'Parcial', tone: 'warn' },
  not_delivered: { label: 'No entregada', tone: 'bad' },
};

const ORDINALS = ['Primera', 'Segunda', 'Tercera', 'Cuarta', 'Quinta'];

/** Entregas de una orden cuando fue más de una o hubo producto que ya no quiso: qué llevó cada una, cuándo y quién la recibió. */
@Component({
  selector: 'app-sales-order-deliveries',
  standalone: true,
  imports: [CurrencyPipe, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sales-order-deliveries.component.html',
  styleUrl: './sales-order-deliveries.component.scss',
})
export class SalesOrderDeliveriesComponent {
  private readonly salesOrders = inject(SalesOrderService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  readonly canStamp = inject(AuthService).hasPermission(ELECTRONIC_INVOICING_PERMISSIONS.stamp);

  readonly orderId = input.required<string>();
  readonly deliveries = input.required<SalesOrderDeliveries>();
  readonly canEdit = input(false);
  readonly changed = output<void>();

  /** Confirma en el mismo renglón antes de cancelar la entrega pendiente. */
  readonly confirming = signal(false);
  readonly saving = signal(false);

  /** Entregas con los productos ya separados: lo que faltó primero, lo completo aparte. */
  readonly rows = computed(() =>
    this.deliveries().deliveries.map((row) => ({
      ...row,
      ...this.resultOf(row),
      title: ORDINALS[row.number] ? `${ORDINALS[row.number]} entrega` : `Entrega ${row.number + 1}`,
      pending: row.lines.filter((line) => line.delivered == null),
      short: row.lines.filter((line) => line.delivered != null && line.delivered < line.quantity),
      complete: row.lines.filter((line) => line.delivered != null && line.delivered >= line.quantity),
    })),
  );
  private readonly openRows = signal<ReadonlySet<number>>(new Set());

  creditNote(invoiceId: string): void {
    openCreditNoteDialog(this.dialog, { invoiceId, fromReturn: true }).subscribe((updated) => {
      if (updated) this.changed.emit();
    });
  }

  isOpen(number: number): boolean {
    return this.openRows().has(number);
  }

  toggle(number: number): void {
    this.openRows.update((current) => {
      const next = new Set(current);
      if (!next.delete(number)) next.add(number);
      return next;
    });
  }

  reasonOf(line: SalesOrderDeliveryLine): string {
    if (!line.reason) return '';
    return line.reason === 'other' && line.reason_notes ? line.reason_notes : DELIVERY_REASON_SHORT[line.reason];
  }

  private resultOf(row: SalesOrderDelivery): { label: string; tone: string } {
    if (row.status === 'cancelled') return { label: 'Cancelada', tone: 'neutral' };
    if (row.result) return RESULT[row.result];
    return { label: row.trip_id ? 'En viaje' : 'Por entregar', tone: 'next' };
  }

  cancelRedelivery(): void {
    this.run(this.salesOrders.cancelRedelivery(this.orderId()), 'Entrega cancelada.');
  }

  applyDrops(): void {
    this.run(this.salesOrders.applyDeliveryDrops(this.orderId()), 'Total actualizado.');
  }

  private run(request: ReturnType<SalesOrderService['cancelRedelivery']>, message: string): void {
    if (this.saving()) return;
    this.saving.set(true);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.confirming.set(false);
        this.toast.success(message);
        this.changed.emit();
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(err?.error?.message || err?.message || 'No se pudo guardar.');
      },
    });
  }
}
