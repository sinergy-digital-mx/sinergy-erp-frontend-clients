import { ChangeDetectionStrategy, Component, ElementRef, ViewEncapsulation, effect, inject, input, output, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { CustomerProductPurchase } from '../../models/sales-order-changes.model';
import { parseApiDateTime } from '../../../../core/utils/api-datetime.util';
import { SalesOrderService } from '../../services/sales-order.service';

export interface CustomerPurchasesTarget {
  productId: string;
  productName: string;
  customerId: string | number;
  customerName: string;
}

/**
 * Ventanita con las últimas 10 compras de un producto por un cliente. Va en su propia ventana del sistema
 * o, si el navegador no puede, flotando sobre la página (`floating`). Usa Shadow DOM para llevarse sus estilos.
 */
@Component({
  selector: 'app-customer-purchases-window',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.ShadowDom,
  templateUrl: './customer-purchases-window.component.html',
  styleUrl: './customer-purchases-window.component.scss',
  host: { '[class.is-floating]': 'floating()' },
})
export class CustomerPurchasesWindowComponent {
  private readonly orders = inject(SalesOrderService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly target = input.required<CustomerPurchasesTarget>();
  readonly floating = input(false);
  readonly closed = output<void>();

  readonly loading = signal(true);
  readonly error = signal('');
  readonly rows = signal<Array<Omit<CustomerProductPurchase, 'date'> & { date: Date | null }>>([]);

  constructor() {
    effect((onCleanup) => {
      const { productId, customerId } = this.target();
      this.loading.set(true);
      this.error.set('');
      this.rows.set([]);
      const request = this.orders.getCustomerPurchases(productId, customerId).subscribe({
        next: (rows) => {
          this.rows.set(rows.map((row) => ({ ...row, date: parseApiDateTime(row.date) })));
          this.loading.set(false);
        },
        error: () => {
          this.error.set('No se pudieron cargar las compras.');
          this.loading.set(false);
        },
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  /** Arrastrar desde el encabezado, sin salirse de la pantalla. */
  startDrag(event: PointerEvent): void {
    if (!this.floating() || (event.target as HTMLElement).closest('button')) return;
    const handle = event.currentTarget as HTMLElement;
    const element = this.host.nativeElement;
    const box = element.getBoundingClientRect();
    const dx = event.clientX - box.left;
    const dy = event.clientY - box.top;
    const move = (e: PointerEvent) => {
      element.style.left = `${Math.max(4, Math.min(e.clientX - dx, window.innerWidth - box.width - 4))}px`;
      element.style.top = `${Math.max(4, Math.min(e.clientY - dy, window.innerHeight - 48))}px`;
      element.style.right = 'auto';
      element.style.bottom = 'auto';
    };
    const stop = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', stop);
      handle.removeEventListener('pointercancel', stop);
    };
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', stop);
    handle.addEventListener('pointercancel', stop);
  }
}
