import { Injectable, inject, signal } from '@angular/core';
import { SalesOrderService } from './sales-order.service';

/**
 * Órdenes por faltante (Mesa de Control) sin fecha de entrega: Ventas tiene que ponerla.
 * Solo hay cuando la organización tiene encendido «Faltantes en otra orden» (Verdulería);
 * en las demás el conteo siempre es 0 y no sale nada.
 */
@Injectable({ providedIn: 'root' })
export class BackorderNoticeService {
  private readonly salesOrders = inject(SalesOrderService);

  /** Badge rojo de Ventas / Órdenes de venta. */
  readonly pendingDate = signal(0);

  refresh(): void {
    this.salesOrders.getWaitingBackorders().subscribe({
      next: (result) => this.pendingDate.set(result.pending_date),
      error: () => undefined,
    });
  }
}
