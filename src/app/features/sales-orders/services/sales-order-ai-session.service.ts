import { Injectable, computed, signal } from '@angular/core';
import { AiOrderSession } from '../../../core/components/ai-order/ai-order-session';
import { AiOrderCustomer, AiOrderLine } from '../../../core/services/ai.service';
import { SalesOrderSaleScope } from '../models/sales-order.model';

/** Datos de la orden (los mismos del alta, con las reglas de Configuración › Órdenes de venta). */
export interface AiOrderData {
  expected_delivery_date: string;
  expected_delivery_time: string;
  fiscal_configuration_id: string;
  billing_branch_id: string;
  sale_scope: SalesOrderSaleScope;
  currency: 'MXN' | 'USD';
  requires_selection_assembly: boolean;
  for_shipping: boolean;
  route_id: string;
  notes: string;
}

function emptyOrder(): AiOrderData {
  return {
    expected_delivery_date: '',
    expected_delivery_time: '',
    fiscal_configuration_id: '',
    billing_branch_id: '',
    sale_scope: 'inventory',
    currency: 'MXN',
    requires_selection_assembly: false,
    for_shipping: false,
    route_id: '',
    notes: '',
  };
}

/** Conversación y borrador de «Crear orden con IA» en Órdenes de venta. */
@Injectable({ providedIn: 'root' })
export class SalesOrderAiSessionService extends AiOrderSession {
  protected readonly prefix = 'so-ai-draft';

  readonly lines = signal<AiOrderLine[]>([]);
  readonly customer = signal<AiOrderCustomer | null>(null);
  readonly customerOptions = signal<AiOrderCustomer[]>([]);
  readonly customerHint = signal<string | null>(null);
  readonly order = signal<AiOrderData>(emptyOrder());
  protected readonly hasDraft = computed(() => this.lines().length > 0);

  protected snapshot(): Record<string, unknown> {
    return {
      lines: this.lines(),
      customer: this.customer(),
      customerOptions: this.customerOptions(),
      customerHint: this.customerHint(),
      order: this.order(),
    };
  }

  protected load(saved: Record<string, any>): void {
    this.lines.set(Array.isArray(saved['lines']) ? saved['lines'] : []);
    this.customer.set(saved['customer'] ?? null);
    this.customerOptions.set(Array.isArray(saved['customerOptions']) ? saved['customerOptions'] : []);
    this.customerHint.set(saved['customerHint'] ?? null);
    this.order.set({ ...emptyOrder(), ...(saved['order'] ?? {}) });
  }
}
