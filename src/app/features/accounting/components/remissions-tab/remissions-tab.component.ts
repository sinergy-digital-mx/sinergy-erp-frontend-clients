import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { ELECTRONIC_INVOICING_PERMISSIONS } from '../../../sales-orders/config/electronic-invoicing-permissions.config';
import { RemissionCustomer, RemissionDetail, RemissionOrder } from '../../models/remission.model';
import { AccountingService } from '../../services/accounting.service';
import { RemissionService } from '../../services/remission.service';
import { openInvoicePdfViewer } from '../invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { RemissionActionDialogComponent, RemissionActionData } from '../remission-action-dialog/remission-action-dialog.component';

/** Remisiones: varias órdenes de un cliente en una sola factura y un solo pago. */
@Component({
  selector: 'app-remissions-tab',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './remissions-tab.component.html',
  styleUrl: './remissions-tab.component.scss',
})
export class RemissionsTabComponent {
  private readonly remissions = inject(RemissionService);
  private readonly accounting = inject(AccountingService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly search$ = new Subject<string>();
  private readonly canStamp = inject(AuthService).hasPermission(ELECTRONIC_INVOICING_PERMISSIONS.stamp);

  readonly customers = signal<RemissionCustomer[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly search = signal('');

  readonly customerId = signal<number | null>(null);
  readonly detail = signal<RemissionDetail | null>(null);
  readonly loadingDetail = signal(false);
  readonly selected = signal<ReadonlySet<string>>(new Set());

  readonly orders = computed(() => this.detail()?.orders ?? []);
  readonly chosen = computed(() => this.orders().filter((order) => this.selected().has(order.id)));
  readonly allSelected = computed(() => this.orders().length > 0 && this.chosen().length === this.orders().length);
  readonly totals = computed(() => ({
    total: this.chosen().reduce((sum, order) => sum + order.total, 0),
    pending: this.chosen().reduce((sum, order) => sum + order.pending, 0),
  }));

  /** Por qué no se pueden facturar juntas; vacío si se puede. */
  readonly invoiceBlock = computed(() => {
    const rows = this.chosen();
    if (!rows.length) return 'Marca las remisiones.';
    if (!this.canStamp) return 'No tienes permiso para facturar.';
    const invoiced = rows.find((order) => order.invoice);
    if (invoiced) return `${invoiced.folio} ya tiene factura.`;
    const toWeigh = rows.find((order) => order.to_weigh);
    if (toWeigh) return `${toWeigh.folio} tiene productos por pesar.`;
    if (new Set(rows.map((order) => order.fiscal_configuration_id)).size > 1) return 'Son de distintas razones sociales.';
    return '';
  });

  readonly payBlock = computed(() => {
    const rows = this.chosen();
    if (!rows.length) return 'Marca las remisiones.';
    return this.totals().pending > 0.009 ? '' : 'Ya están pagadas.';
  });

  constructor() {
    this.search$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(() => this.load());
    this.load();
  }

  onSearch(value: string): void {
    this.search.set(value);
    this.search$.next(value.trim());
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.remissions.customers(this.search().trim()).subscribe({
      next: (rows) => {
        this.customers.set(rows);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.error.set(resolveHttpErrorMessage(error, 'No se pudieron cargar las remisiones'));
      },
    });
  }

  open(customerId: number): void {
    this.customerId.set(customerId);
    this.detail.set(null);
    this.selected.set(new Set());
    this.reloadDetail();
  }

  close(): void {
    this.customerId.set(null);
    this.detail.set(null);
  }

  toggle(id: string): void {
    const next = new Set(this.selected());
    if (!next.delete(id)) next.add(id);
    this.selected.set(next);
  }

  toggleAll(): void {
    this.selected.set(this.allSelected() ? new Set() : new Set(this.orders().map((order) => order.id)));
  }

  openOrder(order: RemissionOrder): void {
    this.dialog
      .open(SalesOrderDetailDialogComponent, { ...ORDER_DETAIL_DIALOG_OPTIONS, data: { orderId: order.id } })
      .afterClosed()
      .subscribe(() => this.reloadDetail());
  }

  openInvoice(id: string, folio: string): void {
    this.accounting.getElectronicInvoicePdfUrl(id).subscribe({
      next: (url) => openInvoicePdfViewer(this.dialog, url, folio),
      error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo abrir la factura')),
    });
  }

  act(action: RemissionActionData['action']): void {
    const detail = this.detail();
    if (!detail || (action === 'invoice' ? this.invoiceBlock() : this.payBlock())) return;
    this.dialog
      .open(RemissionActionDialogComponent, {
        width: '480px',
        maxWidth: '95vw',
        autoFocus: false,
        data: { action, customer: detail.customer, orders: this.chosen() } satisfies RemissionActionData,
      })
      .afterClosed()
      .subscribe((changed) => {
        if (!changed) return;
        this.selected.set(new Set());
        this.reloadDetail();
        this.load();
      });
  }

  private reloadDetail(): void {
    const id = this.customerId();
    if (!id) return;
    this.loadingDetail.set(true);
    this.remissions.orders(id).subscribe({
      next: (detail) => {
        if (this.customerId() !== id) return;
        this.detail.set(detail);
        const ids = new Set(detail.orders.map((order) => order.id));
        this.selected.set(new Set([...this.selected()].filter((order) => ids.has(order))));
        this.loadingDetail.set(false);
      },
      error: (error) => {
        this.loadingDetail.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudieron cargar las remisiones del cliente'));
      },
    });
  }
}
