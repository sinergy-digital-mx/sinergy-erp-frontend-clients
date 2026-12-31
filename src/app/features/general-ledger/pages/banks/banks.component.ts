import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ChevronLeft, ChevronRight, LucideAngularModule, X } from 'lucide-angular';
import { Observable, Subscription } from 'rxjs';
import { ListPagerComponent, LocalPager, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { ToastService } from '../../../../core/services/toast.service';
import { BankAccountsDialogComponent } from '../../../accounting/components/receivables/bank-accounts-dialog/bank-accounts-dialog.component';
import { BankMovementDialogComponent } from '../../components/bank-movement-dialog/bank-movement-dialog.component';
import { EntryDetailDialogComponent } from '../../components/entry-detail-dialog/entry-detail-dialog.component';
import { TermInfoComponent } from '../../components/term-info/term-info.component';
import { explain } from '../../config/glossary.config';
import { BANK_STATES, ENTRY_TYPES } from '../../config/labels.config';
import type { BankMonth, BankMovement, BankMovementState, LedgerBank, StatementImport } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { LedgerContextService } from '../../services/ledger-context.service';
import { formatDay, formatMoney, movePeriod, periodLabel, sum } from '../../utils/ledger-format.util';
import { readBlobError } from '../../utils/read-blob-error.util';

type Filter = BankMovementState | 'not_in_bank';
type Side = 'all' | 'in' | 'out';

/** Estado de cuenta de cada banco, mes por mes, contra las pólizas. */
/** Tope del API por envío. */
const MAX_SELECTED = 200;

@Component({
  selector: 'app-ledger-banks',
  imports: [ListPagerComponent, LucideAngularModule, NgTemplateOutlet, StatStripComponent, TermInfoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './banks.component.html',
  styleUrl: './banks.component.scss',
})
export class BanksComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  readonly context = inject(LedgerContextService);

  readonly icons = { ChevronLeft, ChevronRight, X };
  readonly states = BANK_STATES;
  readonly entryTypes = ENTRY_TYPES;
  readonly formatDay = formatDay;
  readonly formatMoney = formatMoney;
  readonly abs = Math.abs;

  readonly banks = signal<LedgerBank[] | null>(null);
  readonly bankId = signal('');
  readonly result = signal<BankMonth | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly uploading = signal(false);
  readonly filter = signal<Filter | null>(null);
  readonly side = signal<Side>('all');
  readonly selected = signal<ReadonlySet<string>>(new Set());
  /** Lo que trajo el último archivo, para revisarlo o quitarlo. */
  readonly imported = signal<StatementImport | null>(null);

  readonly label = computed(() => periodLabel(this.context.period()));
  readonly bank = computed(() => this.banks()?.find((bank) => bank.id === this.bankId()) ?? null);
  readonly movements = computed(() => this.result()?.movements ?? []);
  readonly rows = computed(() => {
    const filter = this.filter();
    const side = this.side();
    return this.movements().filter(
      (row) => (!filter || row.state === filter) && (side === 'all' || (side === 'in') === row.amount > 0),
    );
  });
  readonly notInBank = computed(() => {
    const side = this.side();
    return (this.result()?.not_in_bank ?? []).filter((row) => side === 'all' || (side === 'in') === row.pending > 0);
  });
  readonly pager = new LocalPager(this.rows);
  readonly missingPager = new LocalPager(this.notInBank);
  /** «Elegir todos» toma solo los de la página que se ve. */
  readonly selectable = computed(() => (this.context.canCreate ? this.pager.rows().filter((row) => row.state === 'missing') : []));
  readonly allSelected = computed(() => !!this.selectable().length && this.selectable().every((row) => this.selected().has(row.id)));
  readonly assetAccounts = computed(() => this.context.postable().filter((account) => account.type === 'asset' && !account.party_type));
  readonly totals = computed(() => ({
    in: sum(this.movements().filter((row) => row.amount > 0).map((row) => row.amount)),
    out: sum(this.movements().filter((row) => row.amount < 0).map((row) => -row.amount)),
  }));
  readonly difference = computed(() => {
    const result = this.result();
    return result?.bank_balance == null ? null : sum([result.bank_balance, -result.ledger_balance]);
  });
  readonly stats = computed<StatStripItem[]>(() => {
    const cell = (key: Filter, label: string, amounts: number[], meta: string, late = false): StatStripItem => ({
      key,
      label,
      count: amounts.length,
      amount: formatMoney(sum(amounts.map(Math.abs))),
      meta,
      info: explain(label),
      tone: late && amounts.length ? 'late' : undefined,
    });
    const of = (state: BankMovementState) => this.movements().filter((row) => row.state === state).map((row) => row.amount);
    return [
      cell('matched', 'Con póliza', of('matched'), 'Ya cuadran'),
      cell('registered', 'Falta su póliza', of('registered'), 'Genera las pólizas del mes', true),
      cell('missing', 'No está en el sistema', of('missing'), 'Solo los tiene el banco', true),
      cell('not_in_bank', 'No aparece en el banco', (this.result()?.not_in_bank ?? []).map((row) => row.pending), 'Solo los tiene contabilidad', true),
    ];
  });
  private request?: Subscription;

  constructor() {
    effect(() => {
      this.context.fiscalId();
      untracked(() => {
        this.banks.set(null);
        this.bankId.set('');
        this.loadBanks();
      });
    });
    effect(() => {
      this.bankId();
      this.context.period();
      this.context.revision();
      untracked(() => {
        this.result.set(null);
        this.load();
      });
    });
  }

  move(months: number): void {
    this.imported.set(null);
    this.context.period.update((period) => movePeriod(period, months));
  }

  selectStat(key: string | null): void {
    this.filter.set(key === this.filter() ? null : (key as Filter | null));
    this.selected.set(new Set());
  }

  setSide(side: Side): void {
    this.side.set(side);
    this.selected.set(new Set());
  }

  toggle(id: string): void {
    const next = new Set(this.selected());
    if (!next.delete(id)) {
      if (next.size >= MAX_SELECTED) return this.limitReached();
      next.add(id);
    }
    this.selected.set(next);
  }

  private limitReached(): void {
    this.toast.warning(`Se eligen hasta ${MAX_SELECTED} movimientos a la vez`);
  }

  toggleAll(): void {
    const next = new Set(this.selected());
    const visible = this.selectable().map((row) => row.id);
    if (visible.every((id) => next.has(id)) || next.size >= MAX_SELECTED) {
      visible.forEach((id) => next.delete(id));
    } else {
      const free = visible.filter((id) => !next.has(id));
      const room = MAX_SELECTED - next.size;
      free.slice(0, room).forEach((id) => next.add(id));
      if (free.length > room) this.limitReached();
    }
    this.selected.set(next);
  }

  upload(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.uploading()) return;
    this.uploading.set(true);
    this.api.uploadStatement(this.context.fiscalId(), this.bankId(), file).subscribe({
      next: (imported) => {
        this.uploading.set(false);
        this.imported.set(imported);
        // Se abre el mes del archivo: casi siempre es el anterior al actual.
        const period = imported.to.slice(0, 7);
        if (period !== this.context.period()) this.context.period.set(period);
        else this.load();
      },
      error: (error) => {
        this.uploading.set(false);
        this.context.showError(error, 'No se pudo leer el archivo del banco');
      },
    });
  }

  undoImport(imported: StatementImport): void {
    this.run(this.api.removeStatement(this.context.fiscalId(), imported.import_id!), 'No se pudo quitar', () => {
      this.imported.set(null);
      this.toast.success('Se quitó lo que trajo ese archivo');
      this.load();
    });
  }

  excel(): void {
    this.run(this.api.bankExcel(this.context.fiscalId(), this.bankId(), this.context.period()), 'No se pudo descargar el Excel');
  }

  setAccount(accountId: string): void {
    this.run(this.api.setBankAccount(this.context.fiscalId(), this.bankId(), accountId || null), 'No se pudo guardar', () => {
      this.banks.update((banks) =>
        (banks ?? []).map((bank) => (bank.id === this.bankId() ? { ...bank, ledger_account_id: accountId || null } : bank)),
      );
      this.load();
    });
  }

  /** Un movimiento: buscar su póliza o crearla. Varios: crear una por cada uno con la misma cuenta. */
  resolve(movements: BankMovement[]): void {
    this.dialog
      .open(BankMovementDialogComponent, {
        width: '640px',
        maxWidth: '95vw',
        autoFocus: false,
        data: { context: this.context, movements },
      })
      .afterClosed()
      .subscribe((saved) => saved && this.load());
  }

  resolveSelected(): void {
    this.resolve(this.movements().filter((row) => this.selected().has(row.id)));
  }

  unlink(row: BankMovement): void {
    this.run(this.api.linkMovement(this.context.fiscalId(), row.id, null), 'No se pudo separar', () => this.load());
  }

  openEntry(id: string): void {
    this.dialog
      .open(EntryDetailDialogComponent, {
        width: '1080px',
        maxWidth: '95vw',
        autoFocus: false,
        data: { id, context: this.context, closed: false },
      })
      .afterClosed()
      .subscribe((changed) => changed && this.load());
  }

  addBank(): void {
    this.dialog
      .open(BankAccountsDialogComponent, {
        autoFocus: false,
        data: {
          fiscalOptions: this.context.fiscals().map(({ id, rfc, razon_social }) => ({ id, rfc, razon_social })),
          fiscalId: this.context.fiscalId(),
        },
      })
      .afterClosed()
      .subscribe(() => this.loadBanks());
  }

  private loadBanks(): void {
    const fiscalId = this.context.fiscalId();
    this.api.banks(fiscalId).subscribe({
      next: (banks) => {
        if (this.context.fiscalId() !== fiscalId) return;
        this.banks.set(banks);
        if (!banks.some((bank) => bank.id === this.bankId())) this.bankId.set(banks[0]?.id ?? '');
      },
      error: (error) => {
        this.banks.set([]);
        this.context.showError(error, 'No se pudieron cargar los bancos');
      },
    });
  }

  private load(): void {
    this.request?.unsubscribe();
    this.selected.set(new Set());
    if (!this.bankId()) return;
    this.loading.set(true);
    this.request = this.api.bankMovements(this.context.fiscalId(), this.bankId(), this.context.period()).subscribe({
      next: (result) => {
        this.result.set(result);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.context.showError(error, 'No se pudieron cargar los movimientos');
      },
    });
  }

  private run(request: Observable<unknown>, fallback: string, done?: () => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        done?.();
      },
      error: async (error) => {
        this.busy.set(false);
        this.context.showError(await readBlobError(error), fallback);
      },
    });
  }
}
