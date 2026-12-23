import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ArrowLeft, LucideAngularModule, X } from 'lucide-angular';
import { catchError, debounceTime, of, switchMap } from 'rxjs';
import { formatCompactBusinessDate } from '../../../../core/utils/api-datetime.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import {
  PosCreditCustomer,
  PosCreditOrder,
  PosCreditPaymentMethod,
  PosCreditPaymentResult,
  PosCreditPaymentRow,
  PosCreditSummary,
} from '../../models/pos-credit-payment.model';
import { formatPosMoney } from '../../models/pos-daily-shift.model';
import { PosShiftPrintService } from '../../services/pos-shift-print.service';
import { POSService } from '../../services/pos.service';
import {
  CreditCurrency,
  creditPending,
  creditRemainingMxn,
  distributeCreditPayment,
} from '../../utils/credit-payment.util';
import { CreditOrderDetailComponent } from './credit-order-detail.component';

export interface CreditPaymentDialogData {
  /** Quién cobra (código de caja). */
  cashierId: string;
  /** Se registró un cobro: la caja vuelve a leer el corte. */
  onRegistered: () => void;
  /** Abre la orden de venta completa. */
  openOrder: (orderId: string) => void;
}

type Tab = 'due' | 'done';

/**
 * Cobrar créditos. Tamaño fijo: clientes a la izquierda; a la derecha su crédito, sus órdenes
 * y abajo el pago. «Cobros hechos» usa la misma estructura.
 */
@Component({
  selector: 'app-credit-payment-dialog',
  standalone: true,
  imports: [LucideAngularModule, CreditOrderDetailComponent],
  templateUrl: './credit-payment-dialog.component.html',
  styleUrl: './credit-payment-dialog.component.scss',
})
export class CreditPaymentDialogComponent {
  private readonly data = inject<CreditPaymentDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<CreditPaymentDialogComponent>);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pos = inject(POSService);
  private readonly print = inject(PosShiftPrintService);

  readonly X = X;
  readonly ArrowLeft = ArrowLeft;
  readonly methods: Array<{ id: PosCreditPaymentMethod; label: string }> = [
    { id: 'cash', label: 'Efectivo' },
    { id: 'card', label: 'Tarjeta' },
    { id: 'transfer', label: 'Transferencia' },
    { id: 'check', label: 'Cheque' },
  ];

  readonly tab = signal<Tab>('due');
  readonly saving = signal(false);
  readonly error = signal('');
  /** En pantallas angostas se ve la lista o el detalle, no los dos. */
  readonly showDetail = signal(false);

  // Clientes
  readonly query = signal('');
  private readonly listVersion = signal(0);
  /** `null` mientras carga la primera vez. */
  readonly customers = signal<PosCreditCustomer[] | null>(null);
  readonly customer = signal<PosCreditCustomer | null>(null);

  // Órdenes del cliente
  readonly loadingOrders = signal(false);
  readonly orders = signal<PosCreditOrder[]>([]);
  readonly credit = signal<PosCreditSummary | null>(null);
  /** Pesos por dólar del día. */
  readonly dailyRate = signal<number | null>(null);
  readonly expanded = signal<string | null>(null);
  readonly loadingTicket = signal<string | null>(null);
  readonly selected = signal<ReadonlySet<string>>(new Set());

  // Pago
  readonly receivedText = signal('');
  /** Importes escritos a mano, tal como se teclean. */
  readonly manualText = signal<ReadonlyMap<string, string>>(new Map());
  readonly currency = signal<CreditCurrency>('MXN');
  readonly method = signal<PosCreditPaymentMethod>('cash');
  readonly reference = signal('');
  /** Mismo id mientras no se confirme el cobro: si se corta la red y reintentan, no se cobra dos veces. */
  private requestId = '';

  // Cobros hechos
  readonly payments = signal<PosCreditPaymentRow[] | null>(null);
  readonly paymentId = signal<string | null>(null);
  readonly payment = signal<PosCreditPaymentResult | null>(null);

  readonly usagePercent = computed(() => {
    const credit = this.credit();
    return credit?.limit_mxn ? Math.round((credit.used_mxn / credit.limit_mxn) * 100) : null;
  });
  readonly received = computed(() => (this.receivedText().trim() ? toAmount(this.receivedText()) : null));
  readonly hasUsd = computed(() => this.orders().some((order) => order.pending_usd != null));
  readonly hasUsdInvoice = computed(() => this.orders().some((order) => order.usd_invoice));
  readonly needsReference = computed(() => this.method() === 'transfer' || this.method() === 'check');
  readonly allSelected = computed(() => !!this.orders().length && this.selected().size === this.orders().length);
  readonly selectedTotal = computed(() =>
    round(
      this.orders()
        .filter((order) => this.selected().has(order.id))
        .reduce((sum, order) => sum + creditPending(order, this.currency()), 0),
    ),
  );
  readonly distribution = computed(() =>
    distributeCreditPayment({
      orders: this.orders(),
      selected: this.selected(),
      manual: new Map([...this.manualText()].map(([id, text]) => [id, toAmount(text)])),
      received: this.received(),
      currency: this.currency(),
    }),
  );
  /** Qué falta para poder cobrar; vacío si todo está bien. */
  readonly blocker = computed(() => {
    const { applied, leftover, exceeds } = this.distribution();
    if (!this.selected().size) return 'Marca las órdenes que paga';
    if (this.orders().some((order) => this.isOver(order))) return 'Un abono pasa del saldo de su orden';
    if (exceeds) return 'Los abonos suman más de lo recibido';
    if (applied <= 0) return 'Escribe cuánto recibiste';
    if (leftover > 0 && this.method() !== 'cash') return `Sobran ${this.money(leftover)}: marca otra orden`;
    if (this.needsReference() && !this.reference().trim()) return 'Escribe la referencia del pago';
    return '';
  });

  constructor() {
    toObservable(computed(() => ({ search: this.query().trim(), version: this.listVersion() })))
      .pipe(
        debounceTime(250),
        switchMap(({ search }) =>
          this.pos.getCreditCustomers(search).pipe(
            catchError((error) => {
              this.error.set(resolveHttpErrorMessage(error, 'No se pudieron leer los créditos'));
              return of([] as PosCreditCustomer[]);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((customers) => this.showCustomers(customers));
  }

  static open(dialog: MatDialog, data: CreditPaymentDialogData): void {
    dialog.open(CreditPaymentDialogComponent, {
      width: '1400px',
      maxWidth: '96vw',
      height: 'min(860px, 92vh)',
      maxHeight: '92vh',
      autoFocus: 'input',
      panelClass: 'pos-dialog-panel',
      data,
    });
  }

  close(): void {
    this.dialogRef.close();
  }

  setTab(tab: Tab): void {
    if (tab === this.tab()) return;
    this.error.set('');
    this.tab.set(tab);
    this.showDetail.set(false);
    if (tab === 'done') this.loadPayments();
    else this.listVersion.update((value) => value + 1);
  }

  // ── Clientes y órdenes ────────────────────────────────────────────────────

  private showCustomers(customers: PosCreditCustomer[]): void {
    this.customers.set(customers);
    // No se cambia de cliente si ya hay órdenes marcadas o si solo se ve la lista.
    if (this.tab() !== 'due' || this.selected().size) return;
    const current = customers.find((row) => row.customer_id === this.customer()?.customer_id);
    const next = current ?? customers[0];
    if (!next) {
      if (!this.query().trim()) this.customer.set(null);
      return;
    }
    if (window.matchMedia('(min-width: 1000px)').matches || current) this.loadCustomer(next);
  }

  openCustomer(customer: PosCreditCustomer): void {
    this.showDetail.set(true);
    if (customer.customer_id !== this.customer()?.customer_id) this.loadCustomer(customer);
  }

  private loadCustomer(customer: PosCreditCustomer): void {
    if (customer.customer_id !== this.customer()?.customer_id) {
      this.orders.set([]);
      this.credit.set(null);
    }
    this.customer.set(customer);
    this.loadingOrders.set(true);
    this.error.set('');
    this.resetPayment();
    this.pos.getCreditOrders(customer.customer_id).subscribe({
      next: ({ orders, credit, usd_exchange_rate }) => {
        if (this.customer()?.customer_id !== customer.customer_id) return;
        this.loadingOrders.set(false);
        this.orders.set(orders);
        this.credit.set(credit);
        this.dailyRate.set(usd_exchange_rate);
        // Si buscó un folio, esa orden ya sale marcada.
        const search = this.query().trim().toLowerCase();
        const match = search ? orders.filter((order) => order.folio.toLowerCase().includes(search)) : [];
        if (match.length === 1) this.selected.set(new Set([match[0].id]));
      },
      error: (error) => {
        if (this.customer()?.customer_id !== customer.customer_id) return;
        this.loadingOrders.set(false);
        this.error.set(resolveHttpErrorMessage(error, 'No se pudieron leer las órdenes'));
      },
    });
  }

  private resetPayment(): void {
    this.selected.set(new Set());
    this.expanded.set(null);
    this.receivedText.set('');
    this.manualText.set(new Map());
    this.currency.set('MXN');
    this.method.set('cash');
    this.reference.set('');
    this.requestId = crypto.randomUUID();
  }

  toggleDetail(id: string): void {
    this.expanded.update((current) => (current === id ? null : id));
  }

  openOrder(id: string): void {
    this.data.openOrder(id);
  }

  openTicket(order: PosCreditOrder): void {
    if (this.loadingTicket()) return;
    this.loadingTicket.set(order.id);
    this.pos.getSaleReceipt(order.id).subscribe({
      next: (receipt) => {
        this.loadingTicket.set(null);
        this.print.preview(`Ticket ${order.folio}`, receipt);
      },
      error: (error) => {
        this.loadingTicket.set(null);
        this.error.set(resolveHttpErrorMessage(error, 'No se pudo leer el ticket'));
      },
    });
  }

  toggle(id: string): void {
    const next = new Set(this.selected());
    if (next.delete(id)) {
      this.manualText.update((current) => new Map([...current].filter(([key]) => key !== id)));
    } else {
      next.add(id);
    }
    this.selected.set(next);
  }

  toggleAll(): void {
    if (this.allSelected()) {
      this.selected.set(new Set());
      this.manualText.set(new Map());
    } else {
      this.selected.set(new Set(this.orders().map((order) => order.id)));
    }
  }

  // ── Pago ──────────────────────────────────────────────────────────────────

  setCurrency(currency: CreditCurrency): void {
    if (currency === this.currency()) return;
    this.currency.set(currency);
    this.receivedText.set('');
    this.manualText.set(new Map());
  }

  setMethod(value: string): void {
    this.method.set(value as PosCreditPaymentMethod);
    this.reference.set('');
  }

  setAmount(id: string, text: string): void {
    this.manualText.update((current) => new Map(current).set(id, text));
    if (!this.selected().has(id)) this.selected.update((current) => new Set(current).add(id));
  }

  autoDistribute(): void {
    this.manualText.set(new Map());
  }

  payAll(): void {
    this.manualText.set(new Map());
    this.receivedText.set(this.selectedTotal().toFixed(2));
  }

  /** Lo que muestra el campo «Abono»: lo tecleado o lo repartido. */
  amountText(id: string): string {
    const manual = this.manualText().get(id);
    if (manual != null) return manual;
    const amount = this.distribution().amounts.get(id);
    return amount ? amount.toFixed(2) : '';
  }

  /** Lo escrito a mano pasa del saldo de la orden. */
  isOver(order: PosCreditOrder): boolean {
    const manual = this.manualText().get(order.id);
    return manual != null && toAmount(manual) > creditPending(order, this.currency());
  }

  remaining(order: PosCreditOrder): number {
    return creditRemainingMxn(order, this.distribution().amounts.get(order.id) ?? 0, this.currency());
  }

  register(): void {
    const customer = this.customer();
    if (!customer || this.saving() || this.blocker()) return;
    this.saving.set(true);
    this.error.set('');
    this.pos
      .registerCreditPayment({
        request_id: this.requestId,
        customer_id: customer.customer_id,
        payment_method: this.method(),
        currency: this.currency(),
        reference_number: this.reference().trim() || undefined,
        allocations: [...this.distribution().amounts].map(([sales_order_id, amount]) => ({ sales_order_id, amount })),
        exchange_rate: this.dailyRate() ?? undefined,
        collected_by_user_id: this.data.cashierId,
      })
      .subscribe({
        next: (result) => {
          this.saving.set(false);
          this.resetPayment();
          this.payment.set(result);
          this.paymentId.set(result.id);
          this.setTab('done');
          this.showDetail.set(true);
          this.data.onRegistered();
          this.printReceipt(result, true);
        },
        error: (error) => {
          this.saving.set(false);
          this.error.set(resolveHttpErrorMessage(error, 'No se pudo registrar el cobro'));
        },
      });
  }

  // ── Cobros hechos ─────────────────────────────────────────────────────────

  private loadPayments(): void {
    this.pos.getCreditPayments().subscribe({
      next: (rows) => {
        this.payments.set(rows);
        if (!this.paymentId() && rows[0]) this.loadPayment(rows[0].id);
      },
      error: (error) => {
        this.payments.set([]);
        this.error.set(resolveHttpErrorMessage(error, 'No se pudieron leer los cobros'));
      },
    });
  }

  openPayment(id: string): void {
    this.showDetail.set(true);
    if (id !== this.payment()?.id) this.loadPayment(id);
  }

  private loadPayment(id: string): void {
    this.paymentId.set(id);
    this.payment.set(null);
    this.error.set('');
    this.pos.getCreditPayment(id).subscribe({
      next: (result) => {
        if (this.paymentId() === id) this.payment.set(result);
      },
      error: (error) => this.error.set(resolveHttpErrorMessage(error, 'No se pudo leer el cobro')),
    });
  }

  retryComplement(id: string): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.pos.retryCreditComplement(id).subscribe({
      next: (result) => {
        this.saving.set(false);
        if (this.paymentId() === id) this.payment.set(result);
        this.loadPayments();
      },
      error: (error) => {
        this.saving.set(false);
        this.error.set(resolveHttpErrorMessage(error, 'No se pudo timbrar el complemento'));
      },
    });
  }

  printReceipt(result: PosCreditPaymentResult, autoPrint = false): void {
    this.print.preview(`Recibo ${result.folio}`, result.ticket, autoPrint);
  }

  needsComplement(result: { complement_status: string }): boolean {
    return ['pending', 'stamping', 'failed'].includes(result.complement_status);
  }

  // ── Formato ───────────────────────────────────────────────────────────────

  /** Importe en la moneda recibida. */
  money(value: number, currency: CreditCurrency = this.currency()): string {
    return currency === 'USD' ? formatPosMoney(value).replace('$', 'USD ') : formatPosMoney(value);
  }

  mxn(value: number): string {
    return formatPosMoney(value);
  }

  date(value: string | null): string {
    return formatCompactBusinessDate(value);
  }
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** «1,250.50» → 1250.5. Lo que no sea número cuenta como 0. */
function toAmount(text: string): number {
  const value = Number(text.replace(/[$,\s]/g, ''));
  return Number.isFinite(value) && value > 0 ? round(value) : 0;
}
