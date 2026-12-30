import { Component, inject, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { Observable } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { parseApiDateTime } from '../../../../core/utils/api-datetime.util';
import { formatPosMoney } from '../../models/pos-daily-shift.model';
import { CancellationRequest, PosCancellationsService } from '../../services/pos-cancellations.service';
import { PosConfirmDialogComponent } from '../pos-confirm-dialog/pos-confirm-dialog.component';

/** Caja › Cancelar: solicitudes de la sucursal. El cajero las ve; solo un gerente autoriza o rechaza. */
@Component({
  selector: 'app-cancellation-requests-panel',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './cancellation-requests-panel.component.html',
  styleUrl: './cancellation-requests-panel.component.scss',
})
export class CancellationRequestsPanelComponent {
  /** Se autorizó o rechazó una: hay que volver a leer las listas de Caja. */
  readonly resolved = output<void>();

  private readonly service = inject(PosCancellationsService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);

  readonly requests = this.service.pending;
  readonly canAuthorize = this.service.canCancel;
  readonly busyId = signal('');
  readonly money = formatPosMoney;

  date(value: string): Date | null {
    return parseApiDateTime(value);
  }

  approve(item: CancellationRequest): void {
    this.confirmThen(
      item,
      {
        title: 'Autorizar cancelación',
        message: `Se cancela ${item.folio} y la mercancía regresa al inventario.`,
        note: item.collected
          ? 'Ya está cobrada: el cobro sigue en el corte. Regresa el dinero y regístralo en «Salida de dinero».'
          : 'No se puede deshacer.',
        cancelLabel: 'No',
        acceptLabel: 'Autorizar',
      },
      () => this.service.approve(item.id),
      `${item.folio} cancelada`,
    );
  }

  reject(item: CancellationRequest): void {
    this.confirmThen(
      item,
      {
        title: 'Rechazar solicitud',
        message: `${item.folio} no se cancela y sigue como estaba.`,
        cancelLabel: 'Volver',
        acceptLabel: 'Rechazar',
      },
      () => this.service.reject(item.id),
      'Solicitud rechazada',
    );
  }

  private confirmThen(
    item: CancellationRequest,
    data: PosConfirmDialogComponent['data'],
    action: () => Observable<unknown>,
    success: string,
  ): void {
    if (this.busyId()) return;
    this.dialog
      .open(PosConfirmDialogComponent, { width: '420px', maxWidth: '95vw', panelClass: 'pos-dialog-panel', data })
      .afterClosed()
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.busyId.set(item.id);
        action().subscribe({
          next: () => {
            this.busyId.set('');
            this.toast.success(success);
            this.resolved.emit();
          },
          error: (error: unknown) => {
            this.busyId.set('');
            this.toast.error(resolveHttpErrorMessage(error, 'No se pudo completar'));
          },
        });
      });
  }
}
