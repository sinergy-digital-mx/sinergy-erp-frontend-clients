import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import {
  CFDI_REGIMEN_RECEPTOR_OPTIONS,
  CFDI_USO_OPTIONS,
} from '../../../sales-orders/models/sales-order-electronic-invoice.model';
import { StampingEnvironmentService } from '../../../settings/services/stamping-environment.service';
import { RemissionDetail, RemissionOrder, RemissionPaymentMethod } from '../../models/remission.model';
import { RemissionService } from '../../services/remission.service';

export interface RemissionActionData {
  action: 'invoice' | 'pay';
  customer: RemissionDetail['customer'];
  orders: RemissionOrder[];
}

const METHODS: { id: RemissionPaymentMethod; label: string; sat: string }[] = [
  { id: 'transfer', label: 'Transferencia', sat: '03' },
  { id: 'cash', label: 'Efectivo', sat: '01' },
  { id: 'check', label: 'Cheque', sat: '02' },
  { id: 'card', label: 'Tarjeta', sat: '04' },
];

const round = (value: number) => Math.round(value * 100) / 100;

function today(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Facturar (y pagar en el mismo paso) o solo registrar el pago de las remisiones marcadas. */
@Component({
  selector: 'app-remission-action-dialog',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './remission-action-dialog.component.html',
  styleUrl: './remission-action-dialog.component.scss',
})
export class RemissionActionDialogComponent {
  readonly data = inject<RemissionActionData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<RemissionActionDialogComponent, boolean>);
  private readonly remissions = inject(RemissionService);
  private readonly toast = inject(ToastService);
  private readonly stamping = inject(StampingEnvironmentService);
  readonly environment = this.stamping.environment;

  readonly methods = METHODS;
  readonly usos = CFDI_USO_OPTIONS.filter((option) => !['CP01', 'CN01'].includes(option.id));
  readonly regimenes = CFDI_REGIMEN_RECEPTOR_OPTIONS;
  readonly isInvoice = this.data.action === 'invoice';
  readonly total = round(this.data.orders.reduce((sum, order) => sum + order.total, 0));
  readonly pending = round(this.data.orders.reduce((sum, order) => sum + order.pending, 0));
  readonly needsRegimen = this.isInvoice && !this.data.customer.regimen;
  readonly missing = [
    !this.data.customer.rfc && 'RFC',
    !this.data.customer.razon_social && 'razón social',
    !this.data.customer.postal_code && 'código postal fiscal',
  ].filter(Boolean).join(', ');

  readonly uso = signal('G03');
  readonly regimen = signal('');
  /** Al facturar: se paga ahora (PUE) o después (PPD con complemento). */
  readonly payNow = signal(this.pending > 0.009);
  readonly method = signal<RemissionPaymentMethod>('transfer');
  readonly amount = signal(this.pending);
  readonly date = signal(today());
  readonly reference = signal('');
  readonly saving = signal(false);
  readonly error = signal('');
  /** La factura ya salió pero falta el pago: solo se reintenta el pago. */
  readonly invoiced = signal('');

  readonly paying = computed(() => !this.isInvoice || this.payNow());
  readonly needsReference = computed(() => this.method() === 'transfer' || this.method() === 'check');
  readonly canSubmit = computed(() => {
    if (this.saving()) return false;
    if (this.isInvoice && !this.invoiced() && (this.missing || (this.needsRegimen && !this.regimen()))) return false;
    if (!this.paying() || this.pending <= 0.009) return true;
    if (this.needsReference() && !this.reference().trim()) return false;
    return !!this.date() && (this.isInvoice || (this.amount() > 0 && this.amount() <= this.pending + 0.001));
  });
  readonly submitLabel = computed(() => {
    if (this.saving()) return 'Procesando…';
    if (this.invoiced() || !this.isInvoice) return 'Registrar pago';
    return this.payNow() && this.pending > 0.009 ? 'Facturar y registrar pago' : 'Facturar';
  });

  constructor() {
    if (this.isInvoice) void this.stamping.load();
  }

  submit(): void {
    if (!this.canSubmit()) return;
    this.error.set('');
    this.saving.set(true);
    if (!this.isInvoice || this.invoiced()) {
      this.pay();
      return;
    }
    // Ya pagadas: la factura sale PUE con la forma elegida, sin registrar otro pago.
    const pue = this.payNow() || this.pending <= 0.009;
    this.remissions
      .invoice({
        customer_id: this.data.customer.id,
        order_ids: this.data.orders.map((order) => order.id),
        uso_cfdi: this.uso(),
        metodo_pago: pue ? 'PUE' : 'PPD',
        forma_pago: pue ? METHODS.find((item) => item.id === this.method())!.sat : undefined,
        regimen_fiscal: this.regimen() || undefined,
      })
      .subscribe({
        next: (invoice) => {
          this.invoiced.set(invoice.folio);
          this.toast.success(`Factura ${invoice.folio} timbrada con ${invoice.orders.length} remisiones.`);
          if (this.payNow() && this.pending > 0.009) this.pay();
          else this.ref.close(true);
        },
        error: (error) => this.fail(error, 'No se pudo facturar'),
      });
  }

  close(): void {
    this.ref.close(!!this.invoiced());
  }

  private pay(): void {
    this.remissions
      .pay({
        customer_id: this.data.customer.id,
        order_ids: this.data.orders.map((order) => order.id),
        amount: this.isInvoice ? undefined : round(this.amount()),
        payment_method: this.method(),
        payment_date: this.date(),
        reference_number: this.reference().trim() || undefined,
        expected_pending: this.pending,
      })
      .subscribe({
        next: (result) => {
          const paid = `Pago de $${result.amount.toFixed(2)} registrado en ${result.orders.length} remisiones.`;
          if (result.failure) this.toast.warning(`${paid} Se detuvo en ${result.failure}`, { duration: 12000 });
          else if (result.complement.message) {
            this.toast.warning(`${paid} Falta el complemento: ${result.complement.message}`, { duration: 12000 });
          } else this.toast.success(result.complement.stamped ? `${paid} Complemento timbrado.` : paid);
          this.ref.close(true);
        },
        error: (error) => this.fail(error, 'No se pudo registrar el pago'),
      });
  }

  private fail(error: unknown, fallback: string): void {
    this.saving.set(false);
    this.error.set(resolveHttpErrorMessage(error, fallback));
  }
}
