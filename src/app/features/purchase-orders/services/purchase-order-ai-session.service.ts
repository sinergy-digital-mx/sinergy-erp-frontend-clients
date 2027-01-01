import { Injectable, computed, signal } from '@angular/core';
import { AiOrderSession } from '../../../core/components/ai-order/ai-order-session';
import { AiPurchaseExpense, AiPurchaseHeader, AiPurchaseVendor } from '../../../core/services/ai.service';
import { PurchaseDraftLine } from '../utils/purchase-ai-draft.util';

/** Datos de la orden: los que lee la IA más razón social y sucursal. */
export interface PurchaseAiOrderData extends AiPurchaseHeader {
  fiscal_configuration_id: string;
  billing_branch_id: string;
}

export function emptyPurchaseOrderData(): PurchaseAiOrderData {
  return {
    fiscal_configuration_id: '',
    billing_branch_id: '',
    currency: null,
    invoice_numbers: [],
    pedimento_number: null,
    customs_date: null,
    customs_exchange_rate: null,
    delivery_date: null,
    notes: null,
    document_total: null,
  };
}

/** Conversación y borrador de «Crear orden con IA» en Órdenes de compra. */
@Injectable({ providedIn: 'root' })
export class PurchaseOrderAiSessionService extends AiOrderSession {
  protected readonly prefix = 'po-ai-draft';

  readonly lines = signal<PurchaseDraftLine[]>([]);
  readonly expenses = signal<AiPurchaseExpense[]>([]);
  readonly vendor = signal<AiPurchaseVendor | null>(null);
  readonly vendorOptions = signal<AiPurchaseVendor[]>([]);
  readonly vendorHint = signal<string | null>(null);
  readonly order = signal<PurchaseAiOrderData>(emptyPurchaseOrderData());
  protected readonly hasDraft = computed(() => this.lines().length > 0 || this.expenses().length > 0);

  protected snapshot(): Record<string, unknown> {
    return {
      lines: this.lines(),
      expenses: this.expenses(),
      vendor: this.vendor(),
      vendorOptions: this.vendorOptions(),
      vendorHint: this.vendorHint(),
      order: this.order(),
    };
  }

  protected load(saved: Record<string, any>): void {
    this.lines.set(Array.isArray(saved['lines']) ? saved['lines'] : []);
    this.expenses.set(Array.isArray(saved['expenses']) ? saved['expenses'] : []);
    this.vendor.set(saved['vendor'] ?? null);
    this.vendorOptions.set(Array.isArray(saved['vendorOptions']) ? saved['vendorOptions'] : []);
    this.vendorHint.set(saved['vendorHint'] ?? null);
    this.order.set({ ...emptyPurchaseOrderData(), ...(saved['order'] ?? {}) });
  }
}
