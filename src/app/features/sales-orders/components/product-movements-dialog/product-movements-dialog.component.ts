import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { SalesOrderService } from '../../services/sales-order.service';
import { ProductMovement, ProductMovements } from '../../models/sales-order-changes.model';

export interface ProductMovementsDialogData {
  productId: string;
  productName: string;
  customerId?: string | number | null;
  customerName?: string | null;
  excludeOrderId?: string | null;
}

type Tab = 'customer' | 'sales' | 'purchases';

/** Últimos movimientos de un producto (Ctrl+H al capturar): con este cliente, ventas y compras. */
@Component({
  selector: 'app-product-movements-dialog',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './product-movements-dialog.component.html',
  styleUrl: './product-movements-dialog.component.scss',
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class ProductMovementsDialogComponent {
  readonly data = inject<ProductMovementsDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ProductMovementsDialogComponent>);
  private readonly orders = inject(SalesOrderService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly movements = signal<ProductMovements | null>(null);
  readonly tab = signal<Tab>('sales');

  readonly tabs = computed(() => {
    const rows = this.movements();
    const out: { key: Tab; label: string; count: number }[] = [];
    if (this.data.customerId) out.push({ key: 'customer', label: 'Este cliente', count: rows?.customer.length ?? 0 });
    out.push({ key: 'sales', label: 'Todas las ventas', count: rows?.sales.length ?? 0 });
    if (rows?.purchases) out.push({ key: 'purchases', label: 'Compras', count: rows.purchases.length });
    return out;
  });
  readonly rows = computed<ProductMovement[]>(() => this.movements()?.[this.tab()] ?? []);
  readonly partyLabel = computed(() => (this.tab() === 'purchases' ? 'Proveedor' : 'Cliente'));

  constructor() {
    this.orders
      .getProductMovements(this.data.productId, {
        customerId: this.data.customerId,
        excludeOrderId: this.data.excludeOrderId,
      })
      .subscribe({
        next: (rows) => {
          this.movements.set(rows);
          this.tab.set(this.data.customerId && rows.customer.length ? 'customer' : 'sales');
          this.loading.set(false);
        },
        error: (error: Error) => {
          this.error.set(error?.message || 'No se pudo cargar el historial');
          this.loading.set(false);
        },
      });
  }

  /** Flechas cambian de pestaña. */
  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const tabs = this.tabs();
    const index = tabs.findIndex((tab) => tab.key === this.tab());
    const next = tabs[(index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
    if (next) this.tab.set(next.key);
    event.preventDefault();
  }

  close(): void {
    this.ref.close();
  }
}
