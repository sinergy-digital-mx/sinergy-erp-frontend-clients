import { Component, Inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Observable } from 'rxjs';
import { LucideAngularModule, AlertTriangle, Check, ShoppingCart, X } from 'lucide-angular';
import {
  CFDI_REGIMEN_RECEPTOR_OPTIONS,
  CFDI_USO_OPTIONS,
  defaultStampEnvironment,
  isLocalStampHost,
} from '../../../sales-orders/models/sales-order-electronic-invoice.model';
import { inferReceptorRegimen } from '../../../customers/utils/fiscal-person-type.util';
import { SalesOrderService } from '../../../sales-orders/services/sales-order.service';
import {
  SalesOrderCreationSettings,
  defaultSalesOrderCreationSettings,
  estimatedDateRequired,
  orderRouteRequired,
  showEstimatedDeliveryDate,
  showOrderRoute,
} from '../../../sales-orders/models/sales-order-creation-settings.model';
import { AssignClientRouteModalComponent } from '../../../customers/components/assign-client-route-modal/assign-client-route-modal.component';
import { MatDialog } from '@angular/material/dialog';

export type PosCheckoutKind = 'sale' | 'quote';

export interface PosCheckoutCustomerFiscal {
  ready: boolean;
  missing: string[];
  /** Datos fiscales actuales del cliente para mostrarlos en el diálogo. */
  rfc?: string;
  razonSocial?: string;
  postalCode?: string;
  /** Código de régimen del receptor (612 física, 601 moral). */
  regimen?: string;
}

/** Cliente seleccionado más sus datos fiscales, tras editarlo o cambiarlo desde el diálogo. */
export interface PosCheckoutCustomerSnapshot {
  label: string;
  fiscal: PosCheckoutCustomerFiscal | null;
}

export interface PosCheckoutCustomerActions {
  /** Abre la edición del cliente (pestaña fiscal) y devuelve los datos actualizados. */
  edit: () => Observable<PosCheckoutCustomerSnapshot | null>;
  /** Abre el selector de cliente y devuelve el cliente elegido. */
  change: () => Observable<PosCheckoutCustomerSnapshot | null>;
}

export interface PosCheckoutConfirmDialogData {
  kind: PosCheckoutKind;
  title: string;
  subtitle: string;
  totalLabel: string;
  /** Total con IVA de la cotización. El anticipo puede ser menor. */
  cartTotal?: number;
  /** Productos ya capturados. En cero, la cotización solo puede ser anticipo. */
  itemCount?: number;
  itemSummary: string;
  /** Nombres de productos en una sola línea. */
  itemLine?: string;
  customerLabel?: string;
  customerFiscal?: PosCheckoutCustomerFiscal;
  customerActions?: PosCheckoutCustomerActions;
  acceptLabel: string;
  queued?: boolean;
  initialForShipping?: boolean | null;
  customerId?: string | number | null;
  defaultRouteId?: string | null;
  /** Observaciones ya guardadas, al reenviar un ticket. */
  initialNotes?: string | null;
  initialAdvanceAmount?: number | null;
  initialAdvanceUsoCfdi?: string | null;
  initialAdvanceMetodoPago?: 'PUE' | 'PPD' | null;
  initialAdvanceStampEnvironment?: 'demo' | 'production' | null;
}

export interface PosCheckoutQuoteResult {
  notes: string;
  advanceAmount: number | null;
  advanceUsoCfdi: string | null;
  advanceMetodoPago: 'PUE' | 'PPD' | null;
  advanceStampEnvironment: 'demo' | 'production' | null;
  advanceFormaPago: '01' | '02' | '03' | '04' | null;
  /** Nombre de la persona cuando el anticipo se timbra a público en general sin cliente. */
  advancePublicName: string | null;
}

export interface PosCheckoutSaleResult {
  forShipping: boolean;
  notes: string;
  estimatedDeliveryDate: string | null;
  routeId: string | null;
}

export type PosCheckoutConfirmResult = boolean | PosCheckoutSaleResult | PosCheckoutQuoteResult;

export function isPosCheckoutQuoteResult(
  value: PosCheckoutConfirmResult | null | undefined,
): value is PosCheckoutQuoteResult {
  return !!value && typeof value === 'object' && 'advanceAmount' in value;
}

const GENERIC_RFCS = new Set(['XAXX010101000', 'XEXX010101000']);

/** Resume los datos fiscales que exige el CFDI de anticipo. */
export function buildCustomerFiscalSnapshot(customer: any): PosCheckoutCustomerFiscal {
  const rfc = String(customer?.fiscal_rfc ?? '').replace(/[\s-]/g, '').toUpperCase();
  const razon = String(customer?.fiscal_razon_social ?? '').trim();
  const postal = String(customer?.fiscal_postal_code ?? '').trim();
  const missing: string[] = [];
  const hasRfc = !!rfc && !GENERIC_RFCS.has(rfc);
  if (!hasRfc) missing.push('RFC');
  if (!razon) missing.push('Razón social');
  if (!/^\d{5}$/.test(postal)) missing.push('Código postal fiscal');
  const regimen = inferReceptorRegimen(rfc, customer?.fiscal_person_type, customer?.fiscal_regimen);
  return {
    ready: missing.length === 0,
    missing,
    rfc: hasRfc ? rfc : '',
    razonSocial: razon,
    postalCode: postal,
    regimen,
  };
}

@Component({
  selector: 'app-pos-checkout-confirm-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './pos-checkout-confirm-dialog.component.html',
  styleUrl: './pos-checkout-confirm-dialog.component.scss',
})
export class PosCheckoutConfirmDialogComponent {
  readonly ShoppingCart = ShoppingCart;
  readonly X = X;
  readonly Check = Check;
  readonly AlertTriangle = AlertTriangle;
  readonly usoOptions = CFDI_USO_OPTIONS;
  readonly quickPercents = [30, 50, 100];

  notesText = signal('');
  forShipping = signal(false);
  rules = signal<SalesOrderCreationSettings>(defaultSalesOrderCreationSettings());
  deliveryDate = signal('');
  routeId = signal('');
  advanceInvoice = signal(false);
  advanceAmountText = signal('');
  usoCfdi = signal('G03');
  metodoPago = signal<'PUE' | 'PPD'>('PUE');
  stampEnvironment = signal<'demo' | 'production'>(defaultStampEnvironment());
  formaPago = signal<'01' | '02' | '03' | '04'>('03');
  customerLabel = signal('');
  customerFiscal = signal<PosCheckoutCustomerFiscal | null>(null);
  customerBusy = signal(false);
  publicName = signal('');

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: PosCheckoutConfirmDialogData,
    private dialogRef: MatDialogRef<PosCheckoutConfirmDialogComponent, PosCheckoutConfirmResult>,
    private salesOrders: SalesOrderService,
    private dialog: MatDialog,
  ) {
    const total = Number(data.cartTotal ?? 0);
    const initialAdvance = Number(data.initialAdvanceAmount ?? 0);
    if (initialAdvance > 0) {
      this.advanceInvoice.set(true);
      this.advanceAmountText.set(initialAdvance.toFixed(2));
    } else if (total > 0) {
      this.advanceAmountText.set(total.toFixed(2));
    }
    if (data.initialAdvanceUsoCfdi) {
      this.usoCfdi.set(data.initialAdvanceUsoCfdi);
    }
    if (data.initialAdvanceMetodoPago) {
      this.metodoPago.set(data.initialAdvanceMetodoPago);
    }
    if (data.initialAdvanceStampEnvironment === 'demo' || data.initialAdvanceStampEnvironment === 'production') {
      this.stampEnvironment.set(data.initialAdvanceStampEnvironment);
    }
    this.customerLabel.set(data.customerLabel ?? '');
    this.customerFiscal.set(data.customerFiscal ?? null);
    if (data.initialForShipping != null) {
      this.forShipping.set(!!data.initialForShipping);
    }
    this.routeId.set(data.defaultRouteId || '');
    this.notesText.set(data.initialNotes?.trim() ?? '');
    if (!this.isQuote()) {
      this.salesOrders.getCreationSettings().subscribe((settings) => {
        this.rules.set(settings);
        if (data.initialForShipping == null) {
          this.forShipping.set(settings.fields.for_shipping.default_value === true);
        }
        if (!this.deliveryDate()) {
          this.deliveryDate.set(this.today());
        }
      });
    }
  }

  showShipping(): boolean {
    return this.rules().fields.for_shipping.visible !== false;
  }

  showDeliveryDate(): boolean {
    return showEstimatedDeliveryDate(this.rules().fields, this.forShipping());
  }

  showRoute(): boolean {
    return showOrderRoute(this.rules().fields, this.rules().routes_enabled, this.forShipping());
  }

  logisticsReady(): boolean {
    if (this.showDeliveryDate() && estimatedDateRequired(this.rules().fields, this.forShipping()) && !this.deliveryDate()) {
      return false;
    }
    if (this.showRoute() && orderRouteRequired(this.rules().fields, this.rules().routes_enabled, this.forShipping()) && !this.routeId()) {
      return false;
    }
    return true;
  }

  openRoute(): void {
    this.dialog
      .open(AssignClientRouteModalComponent, {
        width: '460px',
        maxWidth: '95vw',
        data: {
          customerId: this.data.customerId,
          routes: this.rules().routes,
          selectedRouteId: this.routeId() || this.data.defaultRouteId,
          saveAsDefault: true,
        },
      })
      .afterClosed()
      .subscribe((result) => {
        if (!result?.route_id) return;
        const current = this.rules();
        if (!current.routes.some((row) => row.id === result.route_id)) {
          this.rules.set({
            ...current,
            routes: [...current.routes, { id: result.route_id, name: result.route_name, code: result.route_code }],
          });
        }
        this.routeId.set(result.route_id);
      });
  }

  private today(): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Tijuana',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }

  isQuote(): boolean {
    return this.data.kind === 'quote';
  }

  cancel(): void {
    this.dialogRef.close(false);
  }

  cartTotal(): number {
    return Math.round((Number(this.data.cartTotal ?? 0) + Number.EPSILON) * 100) / 100;
  }

  formatMoney(amount: number): string {
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(amount || 0);
  }

  onAdvanceAmount(value: string | number | null): void {
    this.advanceAmountText.set(value == null ? '' : String(value));
  }

  advanceAmount(): number | null {
    const raw = String(this.advanceAmountText() ?? '').trim().replace(',', '.');
    if (!raw) return null;
    const value = Number(raw);
    if (!Number.isFinite(value)) return null;
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  setPercent(percent: number): void {
    const total = this.cartTotal();
    if (total <= 0) return;
    const amount = Math.round(((total * percent) / 100 + Number.EPSILON) * 100) / 100;
    this.advanceAmountText.set(amount.toFixed(2));
  }

  isPercentActive(percent: number): boolean {
    const total = this.cartTotal();
    const amount = this.advanceAmount();
    if (total <= 0 || amount == null) return false;
    return Math.abs(amount - Math.round(((total * percent) / 100 + Number.EPSILON) * 100) / 100) < 0.01;
  }

  advanceAmountError(): string | null {
    if (!this.advanceInvoice()) return null;
    const amount = this.advanceAmount();
    const total = this.cartTotal();
    if (amount == null || amount <= 0) return 'Escribe el monto del anticipo';
    if (total > 0 && amount - total > 0.01) return 'No puede ser mayor al total de la cotización';
    return null;
  }

  remainingTotal(): number {
    const amount = this.advanceAmount() ?? 0;
    return Math.max(0, Math.round((this.cartTotal() - amount + Number.EPSILON) * 100) / 100);
  }

  hasCustomer(): boolean {
    return !!this.customerFiscal();
  }

  fiscalReady(): boolean {
    return this.customerFiscal()?.ready === true;
  }

  /** Sin cliente o cliente sin RFC/CP fiscal: el anticipo sale a público en general (XAXX, 616, S01). */
  publicInvoice(): boolean {
    return !this.fiscalReady();
  }

  publicNameMissing(): boolean {
    return !this.hasCustomer() && !this.publicName().trim();
  }

  regimenLabel(): string {
    const code = this.customerFiscal()?.regimen ?? '';
    return CFDI_REGIMEN_RECEPTOR_OPTIONS.find((option) => option.id === code)?.name ?? code;
  }

  canEditCustomer(): boolean {
    return !!this.data.customerActions && this.hasCustomer();
  }

  editCustomer(): void {
    this.runCustomerAction(this.data.customerActions?.edit);
  }

  changeCustomer(): void {
    this.runCustomerAction(this.data.customerActions?.change);
  }

  private runCustomerAction(action?: () => Observable<PosCheckoutCustomerSnapshot | null>): void {
    if (!action || this.customerBusy()) return;
    this.customerBusy.set(true);
    action().subscribe({
      next: (snapshot) => {
        this.customerBusy.set(false);
        if (!snapshot) return;
        this.customerLabel.set(snapshot.label);
        this.customerFiscal.set(snapshot.fiscal);
      },
      error: () => this.customerBusy.set(false),
    });
  }

  acceptLabel(): string {
    if (this.isQuote() && this.advanceInvoice()) {
      return this.data.acceptLabel.toLowerCase().includes('enviar')
        ? 'Enviar anticipo a caja'
        : 'Guardar y mandar anticipo a caja';
    }
    return this.data.acceptLabel;
  }

  canConfirm(): boolean {
    if (!this.isQuote()) return this.logisticsReady();
    if (!this.advanceInvoice()) return (this.data.itemCount ?? 1) > 0;
    return !this.publicNameMissing() && !this.advanceAmountError() && !this.customerBusy();
  }

  toggleAdvance(checked: boolean): void {
    this.advanceInvoice.set(checked);
  }

  setFormaPago(value: string): void {
    if (value === '01' || value === '02' || value === '03' || value === '04') {
      this.formaPago.set(value);
    }
  }

  selectStampEnvironment(environment: 'demo' | 'production'): void {
    if (environment === this.stampEnvironment()) return;
    if (environment === 'production' && isLocalStampHost()) {
      const confirmed = window.confirm('Esto timbrará un CFDI real. ¿Continuar?');
      if (!confirmed) return;
    }
    this.stampEnvironment.set(environment);
  }

  confirm(): void {
    if (this.isQuote()) {
      if (!this.canConfirm()) return;
      const advance = this.advanceInvoice();
      this.dialogRef.close({
        notes: this.notesText().trim(),
        advanceAmount: advance ? this.advanceAmount() : null,
        advanceUsoCfdi: advance ? this.usoCfdi() : null,
        advanceMetodoPago: advance ? this.metodoPago() : null,
        advanceStampEnvironment: advance ? this.stampEnvironment() : null,
        advanceFormaPago: advance ? this.formaPago() : null,
        advancePublicName:
          advance && !this.hasCustomer() ? this.publicName().trim() || null : null,
      });
      return;
    }
    if (!this.logisticsReady()) return;
    this.dialogRef.close({
      forShipping: this.forShipping(),
      notes: this.notesText().trim(),
      estimatedDeliveryDate: this.forShipping() ? this.deliveryDate() || null : null,
      routeId: this.showRoute() ? this.routeId() || null : null,
    });
  }
}
