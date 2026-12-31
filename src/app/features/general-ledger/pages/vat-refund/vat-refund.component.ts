import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ChevronLeft, ChevronRight, LucideAngularModule, X } from 'lucide-angular';
import { Observable, Subscription } from 'rxjs';
import { ListPagerComponent, LocalPager, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { ToastService } from '../../../../core/services/toast.service';
import { EntryDetailDialogComponent } from '../../components/entry-detail-dialog/entry-detail-dialog.component';
import { TermInfoComponent } from '../../components/term-info/term-info.component';
import { explain } from '../../config/glossary.config';
import { ENTRY_TYPES } from '../../config/labels.config';
import type { RefundRow, SupportState, SupportUpload } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { LedgerContextService } from '../../services/ledger-context.service';
import { formatDay, formatMoney, movePeriod, periodLabel, sum } from '../../utils/ledger-format.util';
import { readBlobError } from '../../utils/read-blob-error.util';

type Filter = 'complete' | 'invoice' | 'complement' | 'receipt';

const MAX_FILES = 60;
const STATE_LABELS: Record<SupportState, { label: string; tone: string }> = {
  ok: { label: 'Listo', tone: 'good' },
  missing: { label: 'Falta', tone: 'bad' },
  none: { label: 'No hace falta', tone: 'neutral' },
  unknown: { label: 'Sube la factura', tone: 'neutral' },
};

/** Pagos del mes con IVA y los cuatro papeles que pide el SAT para devolverlo, en un solo ZIP. */
@Component({
  selector: 'app-ledger-vat-refund',
  imports: [ListPagerComponent, LucideAngularModule, NgTemplateOutlet, StatStripComponent, TermInfoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vat-refund.component.html',
  styleUrl: './vat-refund.component.scss',
})
export class VatRefundComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  readonly context = inject(LedgerContextService);

  readonly icons = { ChevronLeft, ChevronRight, X };
  readonly types = ENTRY_TYPES;
  readonly states = STATE_LABELS;
  readonly formatDay = formatDay;
  readonly formatMoney = formatMoney;
  readonly result = signal<RefundRow[] | null>(null);
  readonly loading = signal(false);
  readonly busy = signal<'zip' | 'upload' | 'receipt' | null>(null);
  readonly dragging = signal(false);
  readonly filter = signal<Filter | null>(null);
  readonly selected = signal<ReadonlySet<string>>(new Set());
  readonly uploaded = signal<SupportUpload[]>([]);

  readonly label = computed(() => periodLabel(this.context.period()));
  readonly all = computed(() => this.result() ?? []);
  readonly rows = computed(() => {
    const filter = this.filter();
    if (!filter) return this.all();
    return this.all().filter((row) => (filter === 'complete' ? row.complete : row[filter] === 'missing'));
  });
  readonly pager = new LocalPager(this.rows);
  readonly allSelected = computed(() => !!this.rows().length && this.rows().every((row) => this.selected().has(row.entry_id)));
  readonly problems = computed(() => this.uploaded().filter((item) => item.result === 'unmatched' || item.result === 'error'));
  readonly saved = computed(() => this.uploaded().length - this.problems().length);
  readonly stats = computed<StatStripItem[]>(() => {
    const rows = this.all();
    const complete = rows.filter((row) => row.complete);
    const missing = (key: 'invoice' | 'complement' | 'receipt', label: string): StatStripItem => {
      const count = rows.filter((row) => row[key] === 'missing').length;
      return { key, label: `Falta ${label.toLowerCase()}`, count, meta: 'Pagos', info: explain(label), tone: count ? 'late' : undefined };
    };
    return [
      {
        key: null,
        label: 'IVA pagado en el mes',
        count: rows.length,
        amount: formatMoney(sum(rows.map((row) => row.vat))),
        meta: 'Pagos con IVA',
        info: explain('IVA pagado en el mes'),
      },
      {
        key: 'complete',
        label: 'Completos',
        count: complete.length,
        amount: formatMoney(sum(complete.map((row) => row.vat))),
        meta: 'Listos para pedirlo',
        info: explain('Completos'),
        tone: complete.length ? 'good' : undefined,
      },
      missing('invoice', 'Factura'),
      missing('complement', 'Complemento'),
      missing('receipt', 'Comprobante'),
    ];
  });
  private request?: Subscription;

  constructor() {
    effect(() => {
      this.context.fiscalId();
      this.context.period();
      this.context.revision();
      untracked(() => {
        this.result.set(null);
        this.uploaded.set([]);
        this.load();
      });
    });
  }

  move(months: number): void {
    this.context.period.update((period) => movePeriod(period, months));
  }

  selectStat(key: string | null): void {
    this.filter.set(key === this.filter() ? null : (key as Filter | null));
    this.selected.set(new Set());
  }

  toggle(id: string): void {
    const next = new Set(this.selected());
    if (!next.delete(id)) next.add(id);
    this.selected.set(next);
  }

  toggleAll(): void {
    this.selected.set(this.allSelected() ? new Set() : new Set(this.rows().map((row) => row.entry_id)));
  }

  drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.upload(Array.from(event.dataTransfer?.files ?? []));
  }

  choose(input: HTMLInputElement): void {
    this.upload(Array.from(input.files ?? []));
    input.value = '';
  }

  attach(row: RefundRow, input: HTMLInputElement): void {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    this.run('receipt', this.api.addEntryFiles(row.entry_id, files), 'No se pudo guardar el comprobante', () => {
      this.toast.success('Comprobante guardado');
      this.load();
    });
  }

  zip(): void {
    this.run(
      'zip',
      this.api.vatRefundZip(this.context.fiscalId(), this.context.period(), [...this.selected()]),
      'No se pudo armar la carpeta',
    );
  }

  open(row: RefundRow): void {
    this.dialog
      .open(EntryDetailDialogComponent, {
        width: '1080px',
        maxWidth: '95vw',
        autoFocus: false,
        data: { id: row.entry_id, context: this.context, closed: false, tab: 'files' },
      })
      .afterClosed()
      .subscribe((changed) => changed && this.load());
  }

  private upload(files: File[]): void {
    if (!files.length || !this.context.canCreate) return;
    if (files.length > MAX_FILES) {
      this.toast.warning(`Sube hasta ${MAX_FILES} archivos a la vez`);
      return;
    }
    this.uploaded.set([]);
    this.run('upload', this.api.uploadSupport(this.context.fiscalId(), this.context.period(), files), 'No se pudieron subir', (results) => {
      this.uploaded.set(results);
      this.load();
    });
  }

  private load(): void {
    this.request?.unsubscribe();
    this.selected.set(new Set());
    this.loading.set(true);
    this.request = this.api.vatRefund(this.context.fiscalId(), this.context.period()).subscribe({
      next: (rows) => {
        this.result.set(rows);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.context.showError(error, 'No se pudieron cargar los pagos');
      },
    });
  }

  private run<T>(kind: 'zip' | 'upload' | 'receipt', request: Observable<T>, fallback: string, done?: (result: T) => void): void {
    if (this.busy()) return;
    this.busy.set(kind);
    request.subscribe({
      next: (result) => {
        this.busy.set(null);
        done?.(result);
      },
      error: async (error) => {
        this.busy.set(null);
        this.context.showError(await readBlobError(error), fallback);
      },
    });
  }
}
