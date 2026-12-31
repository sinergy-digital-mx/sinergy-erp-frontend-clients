import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { ListPagerComponent, LocalPager, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { PayableVendorDialogComponent } from '../../components/payable-vendor-dialog/payable-vendor-dialog.component';
import { TermInfoComponent } from '../../components/term-info/term-info.component';
import { explain } from '../../config/glossary.config';
import { PAYABLE_BUCKETS } from '../../config/labels.config';
import type { PayableItem, Payables, PayableVendor } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { LedgerContextService } from '../../services/ledger-context.service';
import { formatDay, formatMoney, sum } from '../../utils/ledger-format.util';
import { readBlobError } from '../../utils/read-blob-error.util';

type Filter = 'overdue' | 'soon' | 'cash';

const MATCHES: Record<Filter, (item: PayableItem) => boolean> = {
  overdue: (item) => item.days_late > 0,
  soon: (item) => item.bucket === 'soon',
  cash: (item) => item.payment_method === 'PUE',
};

/** Lo que se le debe a cada proveedor, por días de atraso, contra lo que dice contabilidad. */
@Component({
  selector: 'app-ledger-payables',
  imports: [ListPagerComponent, SearchComponent, StatStripComponent, TermInfoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './payables.component.html',
  styleUrl: './payables.component.scss',
})
export class PayablesComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly dialog = inject(MatDialog);
  readonly context = inject(LedgerContextService);

  readonly buckets = PAYABLE_BUCKETS;
  readonly formatDay = formatDay;
  readonly formatMoney = formatMoney;
  readonly result = signal<Payables | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly filter = signal<Filter | null>(null);
  readonly search = signal('');

  readonly rows = computed(() => {
    const text = plain(this.search());
    const filter = this.filter();
    return (this.result()?.vendors ?? []).filter(
      (vendor) =>
        (!filter || vendor.items.some(MATCHES[filter])) &&
        (!text || plain(`${vendor.name} ${vendor.rfc ?? ''} ${vendor.items.map((item) => `${item.folio} ${item.invoice_folio ?? ''}`).join(' ')}`).includes(text)),
    );
  });
  readonly pager = new LocalPager(this.rows);
  readonly totals = computed(() => ({
    pending: sum(this.rows().map((row) => row.pending)),
    buckets: this.buckets.map(({ key }) => sum(this.rows().map((row) => row.buckets[key]))),
  }));
  readonly stats = computed<StatStripItem[]>(() => {
    const summary = this.result()?.summary;
    if (!summary) return [];
    const vendors = this.result()!.vendors;
    const count = (filter: Filter) => vendors.reduce((total, vendor) => total + vendor.items.filter(MATCHES[filter]).length, 0);
    return [
      {
        key: null,
        label: 'Por pagar',
        count: vendors.length,
        amount: formatMoney(summary.pending),
        meta: summary.pending_usd ? `Más ${formatMoney(summary.pending_usd)} dólares` : 'Proveedores con saldo',
        info: explain('Por pagar'),
      },
      {
        key: 'overdue',
        label: 'Vencido',
        count: count('overdue'),
        amount: formatMoney(summary.overdue),
        meta: 'Ya pasó su fecha',
        info: explain('Vencido'),
        tone: summary.overdue ? 'late' : undefined,
      },
      {
        key: 'soon',
        label: 'Vence en 10 días',
        count: count('soon'),
        amount: formatMoney(summary.buckets.soon),
        meta: 'Prepara el pago',
        info: explain('Vence en 10 días'),
      },
      {
        key: 'cash',
        label: 'De contado sin pagar',
        count: summary.cash_invoices.count,
        amount: formatMoney(summary.cash_invoices.total),
        meta: summary.cash_invoices.late ? `${summary.cash_invoices.late} de meses pasados` : 'Se pagan este mes',
        info: explain('De contado sin pagar'),
        tone: summary.cash_invoices.count ? 'late' : undefined,
      },
    ];
  });
  private request?: Subscription;

  constructor() {
    effect(() => {
      this.context.fiscalId();
      this.context.revision();
      untracked(() => {
        this.result.set(null);
        this.load();
      });
    });
  }

  selectStat(key: string | null): void {
    this.filter.set(key === this.filter() ? null : (key as Filter | null));
  }

  /** Contabilidad y compras no dicen lo mismo. Con dólares no se compara: falta el tipo de cambio de cada póliza. */
  isOff(row: PayableVendor): boolean {
    return row.ledger_balance !== null && !row.pending_usd && Math.abs(row.ledger_balance - row.pending) >= 1;
  }

  open(vendor: PayableVendor): void {
    this.dialog.open(PayableVendorDialogComponent, {
      width: '1000px',
      maxWidth: '95vw',
      autoFocus: false,
      data: { context: this.context, vendor },
    });
  }

  excel(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api.payablesExcel(this.context.fiscalId()).subscribe({
      next: () => this.busy.set(false),
      error: async (error) => {
        this.busy.set(false);
        this.context.showError(await readBlobError(error), 'No se pudo descargar el Excel');
      },
    });
  }

  private load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.request = this.api.payables(this.context.fiscalId()).subscribe({
      next: (result) => {
        this.result.set(result);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.context.showError(error, 'No se pudo cargar lo que se debe');
      },
    });
  }
}

const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
