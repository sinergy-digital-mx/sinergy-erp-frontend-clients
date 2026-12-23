import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ToastService } from '../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../core/utils/http-error-message.util';
import { PosReceiptPreviewDialogComponent } from '../components/pos-receipt-preview-dialog/pos-receipt-preview-dialog.component';
import { PosReceiptPrintService } from './pos-receipt-print.service';
import { POSService } from './pos.service';

/**
 * Imprimir cortes de caja: abre el ticket del corte global o de un parcial para revisarlo e imprimirlo.
 * Con `autoPrint` (al registrar o cerrar) sale directo a la impresora.
 */
@Injectable({ providedIn: 'root' })
export class PosShiftPrintService {
  private readonly pos = inject(POSService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly printer = inject(PosReceiptPrintService);

  open(shiftId: string, partialNumber?: number | null, autoPrint = false): void {
    this.pos.getDailyShiftTicket(shiftId, partialNumber).subscribe({
      next: (receipt) => {
        // Las copias guardadas son las de los tickets de venta: el corte sale en 1 y no las cambia.
        const saleCopies = this.printer.getTicketCopies();
        this.dialog
          .open(PosReceiptPreviewDialogComponent, {
            width: '480px',
            maxWidth: '96vw',
            maxHeight: '94vh',
            panelClass: 'pos-dialog-panel',
            autoFocus: false,
            data: {
              title: partialNumber ? `Corte parcial #${partialNumber}` : 'Corte del día',
              receipt,
              copies: 1,
              autoPrint,
            },
          })
          .afterClosed()
          .subscribe(() => this.printer.setTicketCopies(saleCopies));
      },
      error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo leer el ticket del corte')),
    });
  }
}
