import { Component, computed, inject, input } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { PosReceiptPreviewDialogComponent } from '../../../features/pos/components/pos-receipt-preview-dialog/pos-receipt-preview-dialog.component';
import { openInvoicePdfViewer } from '../../../features/accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { openStampedInvoicePdf } from '../../../features/accounting/utils/open-stamped-invoice-pdf';
import { RemissionService } from '../../../features/accounting/services/remission.service';
import { SalesOrderInvoiceShortcut } from '../../../features/sales-orders/models/sales-order.model';
import { SalesOrderInvoiceService } from '../../../features/sales-orders/services/sales-order-invoice.service';
import { SalesOrderService } from '../../../features/sales-orders/services/sales-order.service';
import { ToastService } from '../../services/toast.service';
import { resolveHttpErrorMessage } from '../../utils/http-error-message.util';
import { PdfOpening } from '../../utils/pdf-opening.util';

/**
 * Ojito junto al folio de una orden de venta: abre la vista previa del ticket.
 * Si la empresa trabaja con remisiones, abre la factura timbrada o, si aún no hay, la remisión.
 * No abre la orden (detiene el clic de la fila).
 */
@Component({
  selector: 'app-order-ticket-button',
  standalone: true,
  imports: [MatTooltipModule],
  template: `
    <button
      type="button"
      class="otb"
      [matTooltip]="label()"
      matTooltipPosition="above"
      [attr.aria-label]="label()"
      [disabled]="!!opening.id()"
      (click)="open($event)">
      <i class="fi" [class.fi-rr-eye]="!opening.id()" [class.fi-rr-spinner]="!!opening.id()" [class.otb__spin]="!!opening.id()" aria-hidden="true"></i>
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
      vertical-align: middle;
    }
    .otb {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      padding: 0;
      border: 1px solid #e5e7eb;
      border-radius: 6px;
      background: #fff;
      color: #4338ca;
      cursor: pointer;
    }
    .otb i {
      font-size: 0.72rem;
      line-height: 1;
    }
    .otb:disabled {
      cursor: progress;
    }
    .otb__spin {
      animation: otb-spin 0.8s linear infinite;
    }
    @keyframes otb-spin {
      to { transform: rotate(360deg); }
    }
    .otb:hover {
      border-color: #c7d2fe;
      background: #eef2ff;
    }
    @media (max-width: 1279.98px) {
      .otb {
        width: 30px;
        height: 30px;
      }
    }
  `,
})
export class OrderTicketButtonComponent {
  readonly orderId = input.required<string | null | undefined>();
  readonly folio = input<string | null | undefined>(null);

  /** Factura de la orden, si la lista ya la trae. */
  readonly invoice = input<SalesOrderInvoiceShortcut | null | undefined>(null);

  private readonly dialog = inject(MatDialog);
  private readonly remissions = inject(RemissionService);
  private readonly invoices = inject(SalesOrderInvoiceService);
  private readonly toast = inject(ToastService);
  private readonly rules = inject(SalesOrderService).rules;
  private readonly usesRemissions = computed(() => this.rules().remissions);
  readonly opening = new PdfOpening();

  /** Timbrada: con UUID. Un borrador o un error de timbrado sigue mostrando la remisión. */
  private readonly stamped = computed(() => !!this.invoice()?.uuid?.trim());
  readonly label = computed(() =>
    !this.usesRemissions() ? 'Ver el ticket' : this.stamped() ? 'Ver la factura' : 'Ver la remisión',
  );

  open(event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    const id = this.orderId();
    if (!id || this.opening.id()) return;
    if (this.usesRemissions()) {
      if (this.stamped()) this.openInvoice(id);
      else this.openRemission(id);
      return;
    }
    this.dialog.open(PosReceiptPreviewDialogComponent, {
      width: '480px',
      maxWidth: '95vw',
      panelClass: 'pos-dialog-panel',
      autoFocus: false,
      data: { salesOrderId: id, useSalesOrderTicketApi: true, title: `Ticket ${this.folio() || ''}`.trim() },
    });
  }

  private openInvoice(id: string): void {
    const invoice = this.invoice();
    // Una nota de crédito o complemento no es la factura: sin id, el util busca la de venta.
    openStampedInvoicePdf(
      this.dialog,
      this.invoices,
      this.toast,
      id,
      (busy) => this.opening.id.set(busy ? id : ''),
      invoice?.tipo_comprobante === 'I' ? invoice.id : null,
      `Factura ${this.folio() || ''}`.trim(),
    );
  }

  private openRemission(id: string): void {
    const folio = this.folio() || '';
    this.opening.run(id, this.remissions.pdfUrl(id)).subscribe({
      next: (url) => openInvoicePdfViewer(this.dialog, url, `Remisión ${folio}`.trim(), `Remision-${folio || id}.pdf`),
      error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo abrir la remisión')),
    });
  }
}
