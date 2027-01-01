import { Component, ElementRef, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { Check, CircleAlert, CircleHelp, LucideAngularModule, Plus, RotateCcw, Search, Trash2, TriangleAlert } from 'lucide-angular';
import { Subject, Subscription, of, timer } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { AiOrderChatComponent, AiOrderSentMessage } from '../../../../core/components/ai-order/ai-order-chat.component';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { AiOrderProduct, AiPurchaseExpense, AiPurchaseReview, AiPurchaseVendor, AiService } from '../../../../core/services/ai.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { VENDOR_FORM_DIALOG_CONFIG, VendorDetailModalComponent } from '../../../settings/components/vendor-detail-modal/vendor-detail-modal.component';
import { Vendor } from '../../../settings/models/vendor.model';
import { VendorService } from '../../../settings/services/vendor.service';
import { PurchaseTabsComponent } from '../../components/purchase-tabs/purchase-tabs.component';
import {
  CreatePurchaseOrderModalComponent,
  PurchaseOrderAiPrefill,
} from '../../components/create-purchase-order-modal/create-purchase-order-modal.component';
import { PurchaseOrderLocationFiscal } from '../../models/purchase-order-location.model';
import { PurchaseOrderAiSessionService, PurchaseAiOrderData, emptyPurchaseOrderData } from '../../services/purchase-order-ai-session.service';
import { PurchaseOrderService } from '../../services/purchase-order.service';
import { parsePedimentoNumber } from '../../utils/pedimento-number.util';
import { PurchaseDraftLine, PurchaseLineCheck, checkPurchaseLine, isRelevantDifference, purchaseDraftTotals } from '../../utils/purchase-ai-draft.util';
import { activePurchaseOrderBranches, activePurchaseOrderFiscals } from '../../utils/purchase-order-location.util';
import { canViewPurchaseOrderRealCost } from '../../utils/purchase-order-real-cost-access.util';

const MAX_EXPENSES = 80;
const EMPTY_REVIEW: AiPurchaseReview = { units: [], duplicates: [] };

/**
 * Crear orden de compra con IA: chat con la factura o cotización del proveedor (y la cuenta de gastos) a la
 * izquierda; a la derecha el borrador con productos, gastos y totales. Con todo confirmado se abre el alta
 * normal ya llena. Los gastos se guardan en Costo real al crear la orden.
 */
@Component({
  selector: 'app-purchase-order-ai',
  imports: [AiOrderChatComponent, FormsModule, LucideAngularModule, PageHeaderComponent, PurchaseTabsComponent],
  templateUrl: './purchase-order-ai.component.html',
  styleUrls: ['../../../../core/components/ai-order/ai-order-page.scss', './purchase-order-ai.component.scss'],
})
export class PurchaseOrderAiComponent implements OnDestroy {
  readonly Check = Check;
  readonly CircleAlert = CircleAlert;
  readonly CircleHelp = CircleHelp;
  readonly Plus = Plus;
  readonly RotateCcw = RotateCcw;
  readonly Search = Search;
  readonly Trash2 = Trash2;
  readonly TriangleAlert = TriangleAlert;

  private readonly ai = inject(AiService);
  private readonly auth = inject(AuthService);
  private readonly vendorService = inject(VendorService);
  private readonly purchaseOrders = inject(PurchaseOrderService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);

  private readonly chat = viewChild(AiOrderChatComponent);
  private readonly vendorInput = viewChild<ElementRef<HTMLInputElement>>('vendorInput');
  private readonly lineInput = viewChild<ElementRef<HTMLInputElement>>('lineInput');

  readonly chatExamples = [
    'Sube la factura o cotización del proveedor, aunque venga en inglés.',
    'Después sube la cuenta de gastos del agente aduanal: se suma a la misma orden.',
    'Corrige platicando: «el flete son 5,000 dólares y viene en la factura», «quita el segundo».',
  ];

  /** La conversación vive en el servicio: no se pierde al cambiar de vista. */
  readonly session = inject(PurchaseOrderAiSessionService);
  readonly sending = this.session.sending;
  readonly lines = this.session.lines;
  readonly expenses = this.session.expenses;
  readonly vendor = this.session.vendor;
  readonly vendorOptions = this.session.vendorOptions;
  readonly vendorHint = this.session.vendorHint;
  readonly order = this.session.order;
  /** Qué se ve en pantallas angostas (en las demás se ven los dos). */
  readonly view = signal<'chat' | 'draft'>('chat');
  /** Gastos y costo real: mismo permiso que la pestaña de la orden. */
  readonly canRealCost = canViewPurchaseOrderRealCost(this.auth);

  // Proveedor
  private readonly vendors = signal<AiPurchaseVendor[]>([]);
  readonly vendorPickerOpen = signal(false);
  readonly vendorSearch = signal('');
  readonly vendorActive = signal(0);
  readonly vendorResults = computed(() => {
    const words = plain(this.vendorSearch()).split(' ').filter(Boolean);
    if (!words.length) return [];
    return this.vendors()
      .filter((row) => words.every((word) => plain(`${row.name} ${row.detail ?? ''}`).includes(word)))
      .slice(0, 12);
  });

  // Razón social y sucursal
  readonly fiscals = signal<PurchaseOrderLocationFiscal[]>([]);
  readonly branches = computed(() =>
    activePurchaseOrderBranches(this.fiscals().find((row) => row.id === this.order().fiscal_configuration_id)),
  );

  // Búsqueda manual de producto (un renglón a la vez)
  readonly searchIndex = signal<number | null>(null);
  readonly searchTerm = signal('');
  readonly searchResults = signal<AiOrderProduct[]>([]);
  readonly searchActive = signal(0);
  readonly searching = signal(false);
  private readonly productSearch$ = new Subject<string>();
  private readonly subs = new Subscription();

  /** Unidades, último costo y facturas repetidas: se consulta al cambiar proveedor, productos o facturas. */
  private readonly review = signal<AiPurchaseReview>(EMPTY_REVIEW);
  readonly reviewing = signal(false);
  readonly reviewFailed = signal(false);
  private readonly reviewRetry = signal(0);
  private readonly reviewKey = computed(() => {
    const ids = [...new Set(this.lines().flatMap((line) => (line.product ? [line.product.id] : [])))].sort();
    const invoices = this.order().invoice_numbers;
    return ids.length || invoices.length ? JSON.stringify([this.vendor()?.id ?? null, ids, invoices]) : '';
  });
  readonly duplicates = computed(() => this.review().duplicates);

  readonly foreignVendor = computed(() => this.vendor()?.vendor_type === 'INTERNATIONAL');
  readonly checks = computed<PurchaseLineCheck[]>(() => {
    const { units } = this.review();
    return this.lines().map((line) => checkPurchaseLine(line, units, this.order().currency, this.foreignVendor()));
  });
  readonly totals = computed(() =>
    purchaseDraftTotals({
      lines: this.lines(),
      checks: this.checks(),
      expenses: this.canRealCost ? this.expenses() : [],
      currency: this.order().currency,
      rate: this.order().customs_exchange_rate,
      documentTotal: this.order().document_total,
    }),
  );
  readonly differs = computed(() => isRelevantDifference(this.totals().difference));

  readonly counts = computed(() => {
    const rows = this.lines();
    return {
      found: rows.filter((line) => line.status === 'found').length,
      ambiguous: rows.filter((line) => line.status === 'ambiguous').length,
      missing: rows.filter((line) => line.status === 'not_found').length,
    };
  });
  readonly pendingLines = computed(() => this.lines().filter((line, index) => this.linePending(line, this.checks()[index])).length);

  readonly pedimentoError = computed(() => {
    const value = this.order().pedimento_number;
    if (!this.foreignVendor() || !value) return null;
    const parsed = parsePedimentoNumber(value);
    return parsed.valid ? null : parsed.message;
  });

  /** Qué falta para poder crear la orden (vacío = lista). */
  readonly blockers = computed(() => {
    const out: string[] = [];
    const order = this.order();
    const lines = this.lines();
    const checks = this.checks();
    const count = (test: (line: PurchaseDraftLine, check: PurchaseLineCheck) => boolean) =>
      lines.filter((line, index) => test(line, checks[index])).length;
    const found = (line: PurchaseDraftLine) => line.status === 'found';
    const { ambiguous, missing } = this.counts();

    if (!this.vendor()) out.push('elige el proveedor');
    if (!order.fiscal_configuration_id) out.push('elige la razón social');
    if (!order.billing_branch_id) out.push('elige la sucursal');
    if (!order.currency) out.push('elige la moneda');
    if (!order.delivery_date) out.push('pon la fecha de entrega');
    if (this.pedimentoError()) out.push('corrige el pedimento');
    if (!lines.length) out.push('agrega productos');
    if (ambiguous) out.push(`elige ${plural(ambiguous, 'producto')}`);
    if (missing) out.push(`busca ${plural(missing, 'producto')} sin encontrar`);
    if (this.reviewing()) out.push('espera a que se revisen los productos');
    else if (this.reviewFailed()) out.push('vuelve a revisar los productos');
    else {
      const units = count((line, check) => found(line) && (!check.unit || !!check.otherUnit));
      const currencies = count((line, check) => found(line) && !!check.otherCurrency);
      const taxes = count((line, check) => found(line) && check.iva == null);
      const costs = count((line, check) => found(line) && check.cost == null);
      if (units) out.push(`confirma la unidad de ${plural(units, 'producto')}`);
      if (currencies) out.push(`revisa la moneda de ${plural(currencies, 'producto')}`);
      if (costs) out.push(`pon el costo de ${plural(costs, 'producto')}`);
      if (taxes) out.push(`pon el IVA de ${plural(taxes, 'producto')}`);
    }
    if (count((line) => !(Number(line.quantity) > 0))) out.push('pon las cantidades que faltan');
    if (this.canRealCost) {
      if (this.expenses().some((expense) => !expense.concept.trim() || expense.amount == null)) out.push('completa los gastos');
      if (this.totals().needsRate) out.push('pon el tipo de cambio del pedimento');
    }
    return out;
  });

  constructor() {
    this.session.attach();
    // Copia al equipo lo que se va capturando.
    effect((onCleanup) => {
      this.session.messages();
      this.session.draft();
      this.lines();
      this.expenses();
      this.vendor();
      this.order();
      const pending = setTimeout(() => this.session.persist(), 400);
      onCleanup(() => clearTimeout(pending));
    });
    effect((onCleanup) => {
      const key = this.reviewKey();
      this.reviewRetry();
      this.reviewFailed.set(false);
      if (!key) {
        this.review.set(EMPTY_REVIEW);
        this.reviewing.set(false);
        return;
      }
      const [vendorId, productIds, invoices] = JSON.parse(key) as [string | null, string[], string[]];
      this.reviewing.set(true);
      // Espera corta: el número de factura se escribe letra por letra.
      const request = timer(300)
        .pipe(switchMap(() => this.ai.purchaseOrderReview(vendorId, productIds, invoices)))
        .subscribe({
          next: (review) => {
            this.review.set(review);
            this.reviewing.set(false);
          },
          error: () => {
            this.review.set(EMPTY_REVIEW);
            this.reviewing.set(false);
            this.reviewFailed.set(true);
          },
        });
      onCleanup(() => request.unsubscribe());
    });
    this.subs.add(
      this.productSearch$
        .pipe(
          debounceTime(250),
          distinctUntilChanged(),
          switchMap((term) => {
            if (term.trim().length < 2) return of([] as AiOrderProduct[]);
            this.searching.set(true);
            return this.ai
              .searchPurchaseProducts(term.trim(), this.order().billing_branch_id || null)
              .pipe(catchError(() => of([] as AiOrderProduct[])));
          }),
        )
        .subscribe((rows) => {
          this.searching.set(false);
          this.searchResults.set(rows);
          this.searchActive.set(0);
        }),
    );
    this.loadVendors();
    this.loadLocations();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
    this.session.persist();
  }

  // ---------- Datos ----------

  private loadVendors(): void {
    this.vendorService.getAllActiveVendors().subscribe({
      next: (rows) => this.vendors.set(rows.map(toVendorOption)),
      error: () => this.toast.error('No se pudieron cargar los proveedores'),
    });
  }

  private loadLocations(): void {
    this.purchaseOrders.getLocations().subscribe({
      next: ({ data }) => {
        const fiscals = activePurchaseOrderFiscals(data ?? []);
        this.fiscals.set(fiscals);
        const current = this.order().fiscal_configuration_id;
        if (fiscals.some((row) => row.id === current)) {
          this.pickBranch();
          return;
        }
        const mine = this.auth.getDefaultListFiscalConfigurationId() || this.auth.getFiscalConfigurationId();
        const pick = fiscals.find((row) => row.id === mine) ?? (fiscals.length === 1 ? fiscals[0] : null);
        this.onFiscalChange(pick?.id ?? '');
      },
      error: () => this.toast.error('No se pudieron cargar las razones sociales'),
    });
  }

  patchOrder(patch: Partial<PurchaseAiOrderData>): void {
    this.order.update((current) => ({ ...current, ...patch }));
  }

  onFiscalChange(fiscalId: string): void {
    this.patchOrder({ fiscal_configuration_id: fiscalId, billing_branch_id: '' });
    this.pickBranch();
  }

  private pickBranch(): void {
    const branches = this.branches();
    if (!branches.length || branches.some((row) => row.id === this.order().billing_branch_id)) return;
    const mine = this.auth.getDefaultListBillingBranchId() || this.auth.getBillingBranchId();
    const pick = branches.find((row) => row.id === mine) ?? (branches.length === 1 ? branches[0] : null);
    if (pick) this.patchOrder({ billing_branch_id: pick.id });
  }

  setInvoices(value: string): void {
    this.patchOrder({ invoice_numbers: value.split(',').map((item) => item.trim()).filter(Boolean) });
  }

  setRate(value: number | null): void {
    this.patchOrder({ customs_exchange_rate: Number(value) > 0 ? Number(value) : null });
  }

  retryReview(): void {
    this.reviewRetry.update((count) => count + 1);
  }

  // ---------- Chat ----------

  /** El chat ya agregó el mensaje y marcó `sending`; aquí se consulta a la IA. */
  readonly askAi = ({ text, history, files, turn }: AiOrderSentMessage): void => {
    const { fiscal_configuration_id: _fiscal, billing_branch_id: branchId, ...header } = this.order();
    this.ai
      .purchaseOrderTurn({
        message: text,
        files,
        history,
        draft: {
          ...header,
          lines: this.lines().map((line) => ({
            ref: line.ref,
            code: line.code,
            quantity: line.quantity,
            unit: line.unit,
            unit_cost: line.unit_cost,
            amount: line.amount,
            iva_percentage: line.iva_percentage,
            note: line.note,
            product_id: line.status === 'found' && line.product ? line.product.id : null,
          })),
          expenses: this.expenses(),
        },
        vendorId: this.vendor()?.id ?? null,
        branchId: branchId || null,
      })
      .subscribe({
        next: ({ reply, vendor, lines, expenses, ...data }) => {
          // Se empezó otra conversación: la respuesta ya no aplica.
          if (turn !== this.session.turn) return;
          this.sending.set(false);
          this.session.messages.update((list) => [...list, { role: 'assistant', text: reply, files: [] }]);
          const units = new Map(this.lines().map((line) => [lineKey(line), line]));
          this.lines.set(
            lines.map((line) => {
              const before = units.get(lineKey(line));
              // La unidad que eligió el usuario vale mientras siga siendo el mismo producto.
              const keep = before?.product && before.product.id === line.product?.id && before.unit === line.unit;
              return { ...line, uom_id: keep ? before.uom_id : null };
            }),
          );
          this.expenses.set(expenses);
          this.patchOrder({ ...data, currency: data.currency ?? this.order().currency });
          if (!this.vendor()) {
            this.vendor.set(vendor.selected);
            this.vendorOptions.set(vendor.options);
            this.vendorHint.set(vendor.hint);
          }
          this.closeSearch();
          this.session.persist();
          this.chat()?.focus();
        },
        error: (error) => {
          if (turn !== this.session.turn) return;
          this.sending.set(false);
          this.session.messages.update((list) => [
            ...list,
            { role: 'assistant', text: resolveHttpErrorMessage(error, 'No pude leer el documento. Intenta otra vez.'), files: [], error: true },
          ]);
        },
      });
  };

  reset(): void {
    if (this.sending()) return;
    this.view.set('chat');
    const { fiscal_configuration_id, billing_branch_id } = this.order();
    this.session.clear();
    this.order.set({ ...emptyPurchaseOrderData(), fiscal_configuration_id, billing_branch_id });
    this.vendorPickerOpen.set(false);
    this.closeSearch();
    this.chat()?.focus();
  }

  showView(view: 'chat' | 'draft'): void {
    this.view.set(view);
    if (view === 'chat') this.chat()?.scrollToEnd();
  }

  // ---------- Proveedor ----------

  pickVendor(vendor: AiPurchaseVendor): void {
    this.vendor.set(vendor);
    this.vendorOptions.set([]);
    this.vendorPickerOpen.set(false);
    this.vendorSearch.set('');
  }

  changeVendor(): void {
    this.vendorPickerOpen.set(true);
    this.vendorSearch.set('');
    setTimeout(() => this.vendorInput()?.nativeElement.focus());
  }

  onVendorSearch(value: string): void {
    this.vendorSearch.set(value);
    this.vendorActive.set(0);
  }

  onVendorBlur(): void {
    if (this.vendor() && !this.vendorSearch()) this.vendorPickerOpen.set(false);
  }

  onVendorKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.vendorSearch.set('');
      if (this.vendor()) this.vendorPickerOpen.set(false);
      return;
    }
    const picked = moveInList(event, this.vendorResults(), this.vendorActive, '.sai-results--customer');
    if (picked) this.pickVendor(picked);
  }

  createVendor(): void {
    this.dialog
      .open(VendorDetailModalComponent, { ...VENDOR_FORM_DIALOG_CONFIG, data: { vendor: null } })
      .afterClosed()
      .subscribe((created?: Vendor) => {
        if (!created?.id) return;
        const option = toVendorOption(created);
        this.vendors.update((rows) => [option, ...rows]);
        this.pickVendor(option);
      });
  }

  // ---------- Renglones ----------

  linePending(line: PurchaseDraftLine, check: PurchaseLineCheck): boolean {
    if (line.status !== 'found' || !(Number(line.quantity) > 0)) return true;
    return !this.reviewing() && (!check.unit || !!check.otherUnit || !!check.otherCurrency || check.cost == null || check.iva == null);
  }

  patchLine(index: number, patch: Partial<PurchaseDraftLine>): void {
    this.lines.update((rows) => rows.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  setNumber(index: number, field: 'quantity' | 'unit_cost' | 'iva_percentage', value: unknown): void {
    const number = value === null || value === '' ? NaN : Number(value);
    const valid = Number.isFinite(number) && number >= 0 && (field !== 'quantity' || number > 0) && (field !== 'iva_percentage' || number <= 100);
    this.patchLine(index, { [field]: valid ? number : null });
  }

  chooseProduct(index: number, product: AiOrderProduct): void {
    this.patchLine(index, { status: 'found', source: 'user', product, uom_id: null });
    if (this.searchIndex() === index) this.closeSearch();
  }

  /** Vuelve a mostrar las opciones (para cambiar un producto ya elegido). */
  reopenLine(index: number): void {
    const line = this.lines()[index];
    if (!line.options.length) {
      this.openSearch(index);
      return;
    }
    const options = line.product && !line.options.some((item) => item.id === line.product!.id) ? [line.product, ...line.options] : line.options;
    this.patchLine(index, { status: 'ambiguous', product: null, uom_id: null, options });
  }

  removeLine(index: number): void {
    this.lines.update((rows) => rows.filter((_, i) => i !== index));
    this.closeSearch();
  }

  openSearch(index: number): void {
    this.searchIndex.set(index);
    this.searchResults.set([]);
    this.onSearchTerm(this.lines()[index].ref);
    setTimeout(() => this.lineInput()?.nativeElement.select());
  }

  onSearchTerm(value: string): void {
    this.searchTerm.set(value);
    this.productSearch$.next(value);
  }

  onProductKeydown(event: KeyboardEvent, index: number): void {
    if (event.key === 'Escape') {
      this.closeSearch();
      return;
    }
    const picked = moveInList(event, this.searchResults(), this.searchActive, '.sai-results--product');
    if (picked) this.chooseProduct(index, picked);
  }

  closeSearch(): void {
    this.searchIndex.set(null);
    this.searchTerm.set('');
    this.searchResults.set([]);
    // La misma búsqueda debe volver a correr si se abre otra vez.
    this.productSearch$.next('');
  }

  sourceLabel(line: PurchaseDraftLine): string {
    switch (line.source) {
      case 'learned':
        return 'Aprendido de compras anteriores';
      case 'user':
        return 'Elegido por ti';
      case 'ai':
        return 'Sugerido por la IA';
      default:
        return 'Coincide con el catálogo';
    }
  }

  // ---------- Gastos ----------

  addExpense(): void {
    if (this.expenses().length >= MAX_EXPENSES) return;
    this.expenses.update((rows) => [...rows, { concept: '', amount: null, currency: 'MXN', include_in_invoice: false }]);
  }

  patchExpense(index: number, patch: Partial<AiPurchaseExpense>): void {
    this.expenses.update((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  setExpenseAmount(index: number, value: unknown): void {
    const amount = value === null || value === '' ? NaN : Number(value);
    this.patchExpense(index, { amount: Number.isFinite(amount) && amount >= 0 ? Math.round(amount * 100) / 100 : null });
  }

  removeExpense(index: number): void {
    this.expenses.update((rows) => rows.filter((_, i) => i !== index));
  }

  readonly abs = Math.abs;

  money(value: number | null | undefined, decimals = 2): string {
    if (value == null) return '—';
    return new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: decimals }).format(value);
  }

  // ---------- Crear ----------

  createOrder(): void {
    const vendor = this.vendor();
    if (!vendor || this.blockers().length) return;
    const order = this.order();
    const lines = this.lines();
    const checks = this.checks();
    const currency = order.currency!;
    const expenses = this.canRealCost ? this.expenses().filter((expense) => Number(expense.amount) > 0) : [];
    const hasRealCost = this.canRealCost && (expenses.length > 0 || !!order.customs_exchange_rate);

    const aiOrder: PurchaseOrderAiPrefill = {
      vendor: { id: vendor.id, name: vendor.name, rfc: vendor.detail, vendor_type: vendor.vendor_type },
      fiscal_configuration_id: order.fiscal_configuration_id,
      billing_branch_id: order.billing_branch_id,
      expected_delivery_date: order.delivery_date!,
      pedimento_number: this.foreignVendor() ? order.pedimento_number : null,
      vendor_invoice_numbers: order.invoice_numbers,
      notes: order.notes ?? '',
      lines: lines.map((line, index) => ({
        product_id: line.product!.id,
        product_name: line.product!.name,
        product_sku: line.product!.sku ?? '',
        uom_id: checks[index].unit!.uom_id,
        uom_name: checks[index].unit!.name,
        quantity: Number(line.quantity),
        unit_total: checks[index].cost!,
        iva_percentage: checks[index].iva!,
        currency,
        notes: line.note?.trim() ?? '',
      })),
      real_cost: hasRealCost
        ? {
            customs_date: order.customs_date,
            customs_exchange_rate: order.customs_exchange_rate,
            extra_costs: expenses.map((expense) => ({ ...expense, concept: expense.concept.trim(), amount: Number(expense.amount) })),
          }
        : null,
    };
    this.dialog
      .open(CreatePurchaseOrderModalComponent, {
        width: '1200px',
        maxWidth: '96vw',
        maxHeight: '92vh',
        panelClass: 'create-purchase-order-modal',
        data: { aiOrder },
      })
      .afterClosed()
      .subscribe((created) => {
        if (!created) return;
        // La próxima factura de este proveedor sale sola.
        this.ai
          .learnPurchaseAliases(
            vendor.id,
            lines.map((line) => ({ ref: line.ref, ...(line.code ? { code: line.code } : {}), product_id: line.product!.id })),
          )
          .subscribe({ error: () => undefined });
        this.reset();
        void this.router.navigate(['/purchase-orders']);
      });
  }
}

function lineKey(line: { ref: string; code: string | null }): string {
  return `${line.code ?? ''}|${line.ref}`;
}

function toVendorOption(vendor: Vendor): AiPurchaseVendor {
  return {
    id: vendor.id,
    name: (vendor.company_name || vendor.razon_social || vendor.name || 'Proveedor').trim(),
    detail: vendor.rfc?.trim() || vendor.tax_id?.trim() || null,
    vendor_type: vendor.vendor_type ?? null,
  };
}

function plain(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/** Flechas para moverse en una lista de resultados; con Enter devuelve el elegido. */
function moveInList<T>(event: KeyboardEvent, rows: readonly T[], active: { (): number; set(value: number): void }, list: string): T | null {
  if (!rows.length) return null;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    active.set((active() + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length);
    setTimeout(() => document.querySelector(`${list} .is-active`)?.scrollIntoView({ block: 'nearest' }));
    return null;
  }
  if (event.key !== 'Enter') return null;
  event.preventDefault();
  return rows[active()] ?? null;
}
