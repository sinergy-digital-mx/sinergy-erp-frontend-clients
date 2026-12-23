import { Component, computed, inject, signal } from '@angular/core';
import { toSignal, toObservable } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ArrowLeft, LucideAngularModule, X } from 'lucide-angular';
import { catchError, debounceTime, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { formatCompactBusinessDate } from '../../../../core/utils/api-datetime.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import {
  PosCreditCustomer,
  PosCreditOrder,
  PosCreditPaymentMethod,
  PosCreditPaymentResult,
  PosCreditPaymentRow,
} from '../../models/pos-credit-payment.model';
import { formatPosMoney, formatPosUsd } from '../../models/pos-daily-shift.model';
import { PosShiftPrintService } from '../../services/pos-shift-print.service';
import { POSService } from '../../services/pos.service';
import {
  CreditCurrency,
  creditPending,
  creditRemainingMxn,
  distributeCreditPayment,
} from '../../utils/credit-payment.util';

export interface CreditPaymentDialogData {
  /** Quién cobra (código de caja). */
  cashierId: string;
  /** Se registró un cobro: la caja vuelve a leer el corte. */
  onRegistered: () => void;
}

type Step = 'customers' | 'orders' | 'done' | 'recent';

/** Cobrar créditos: un solo pago del cliente para varias órdenes con saldo. */
@Component({
  selector: 'app-credit-payment-dialog',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './credit-payment-dialog.component.html',
  styleUrl: './credit-payment-dialog.component.scss',
})
export class CreditPaymentDialogComponent {
  private readonly data = inject<CreditPaymentDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<CreditPaymentDialogComponent>);
  private readonly dialog = inject(MatDialog);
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

  readonly step = signal<Step>('customers');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');

  readonly query = signal('');
  /** `null` mientras busca. */
  readonly customers = toSignal(
    toObservable(this.query).pipe(
      map((value) => value.trim()),
      debounceTime(300),
      distinctUntilChanged(),
      switchMap((search) =>
        this.pos.getCreditCustomers(search).pipe(
          catchError((error) => {
            this.error.set(resolveHttpErrorMessage(error, 'No se pudieron leer los créditos'));
            return of([] as PosCreditCustomer[]);
          }),
          startWith(null),
        ),
      ),
    ),
    { initialValue: null },
  );

  readonly customer = signal<PosCreditCustomer | null>(null);
  readonly orders = signal<PosCreditOrder[]>([]);
  readonly selected = signal<ReadonlySet<string>>(new Set());
  readonly receivedText = signal('');
  /** Importes escritos a mano, tal como se teclean. */
  readonly manualText = signal<ReadonlyMap<string, string>>(new Map());
  readonly currency = signal<CreditCurrency>('MXN');
  readonly method = signal<PosCreditPaymentMethod>('cash');
  readonly reference = signal('');
  readonly result = signal<PosCreditPaymentResult | null>(null);
  readonly recent = signal<PosCreditPaymentRow[]>([]);
  /** Mismo id mientras no se confirme el cobro: si se corta la red y reintentan, no se cobra dos veces. */
  private requestId = '';

  readonly received = computed(() => (this.receivedText().trim() ? toAmount(this.receivedText()) : null));
  readonly hasUsd = computed(() => this.orders().some((order) => order.pending_usd != null));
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
  /** Aviso que impide cobrar; vacío si todo está bien. */
  readonly blocker = computed(() => {
    const { applied, leftover, exceeds } = this.distribution();
    if (!this.selected().size) return 'Marca las órdenes que paga.';
    if (this.orders().some((order) => this.isOver(order))) return 'Un abono pasa del saldo de su orden.';
    if (exceeds) return 'Los abonos suman más de lo recibido.';
    if (applied <= 0) return 'Escribe cuánto recibiste.';
    if (leftover > 0 && this.method() !== 'cash') return `Sobran ${this.money(leftover)}: marca otra orden o baja lo recibido.`;
    if (this.needsReference() && !this.reference().trim()) return 'Escribe la referencia del pago.';
    return '';
  });

  static open(dialog: MatDialog, data: CreditPaymentDialogData): void {
    dialog.open(CreditPaymentDialogComponent, {
      width: '1080px',
      maxWidth: '96vw',
      maxHeight: '90vh',
      autoFocus: 'input',
      panelClass: 'pos-dialog-panel',
      data,
    });
  }

  close(): void {
    this.dialogRef.close();
  }

  back(): void {
    this.error.set('');
    this.step.set('customers');
  }

  /** Vuelve a la lista con los saldos al día. */
  another(): void {
    this.dialogRef.afterClosed().subscribe(() => CreditPaymentDialogComponent.open(this.dialog, this.data));
    this.dialogRef.close();
  }

  openCustomer(customer: PosCreditCustomer): void {
    this.loading.set(true);
    this.error.set('');
    this.pos.getCreditOrders(customer.customer_id).subscribe({
      next: (orders) => {
        this.customer.set(customer);
        this.orders.set(orders);
        this.receivedText.set('');
        this.manualText.set(new Map());
        this.currency.set('MXN');
        this.method.set('cash');
        this.reference.set('');
        this.requestId = crypto.randomUUID();
        // Si buscó un folio, esa orden ya sale marcada.
        const search = this.query().trim().toLowerCase();
        const match = search ? orders.filter((order) => order.folio.toLowerCase().includes(search)) : [];
        this.selected.set(new Set(match.length === 1 ? [match[0].id] : []));
        this.loading.set(false);
        this.step.set('orders');
      },
      error: (error) => {
        this.loading.set(false);
        this.error.set(resolveHttpErrorMessage(error, 'No se pudieron leer las órdenes'));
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

  setCurrency(currency: CreditCurrency): void {
    if (currency === this.currency()) return;
    this.currency.set(currency);
    this.receivedText.set('');
    this.manualText.set(new Map());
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

  /** Lo que muestra el campo «Abona»: lo tecleado o lo repartido. */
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
        collected_by_user_id: this.data.cashierId,
      })
      .subscribe({
        next: (result) => {
          this.saving.set(false);
          this.result.set(result);
          this.step.set('done');
          this.data.onRegistered();
          this.printReceipt(result, true);
        },
        error: (error) => {
          this.saving.set(false);
          this.error.set(resolveHttpErrorMessage(error, 'No se pudo registrar el cobro'));
        },
      });
  }

  openRecent(): void {
    this.loading.set(true);
    this.error.set('');
    this.pos.getCreditPayments().subscribe({
      next: (rows) => {
        this.recent.set(rows);
        this.loading.set(false);
        this.step.set('recent');
      },
      error: (error) => {
        this.loading.set(false);
        this.error.set(resolveHttpErrorMessage(error, 'No se pudieron leer los cobros'));
      },
    });
  }

  openPayment(id: string): void {
    this.loading.set(true);
    this.error.set('');
    this.pos.getCreditPayment(id).subscribe({
      next: (result) => {
        this.loading.set(false);
        this.result.set(result);
        this.step.set('done');
      },
      error: (error) => {
        this.loading.set(false);
        this.error.set(resolveHttpErrorMessage(error, 'No se pudo leer el cobro'));
      },
    });
  }

  retryComplement(id: string): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.pos.retryCreditComplement(id).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.result.set(result);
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

  /** Importe en la moneda recibida. */
  money(value: number, currency: CreditCurrency = this.currency()): string {
    return currency === 'USD' ? formatPosUsd(value) : formatPosMoney(value);
  }

  mxn(value: number): string {
    return formatPosMoney(value);
  }

  date(value: string): string {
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
