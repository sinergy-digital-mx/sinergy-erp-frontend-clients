import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
import { ListPagerComponent, LocalPager, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { AccountMovementsDialogComponent } from '../../components/account-movements-dialog/account-movements-dialog.component';
import { ReportPeriodComponent } from '../../components/report-period/report-period.component';
import { TermInfoComponent } from '../../components/term-info/term-info.component';
import { withInfo } from '../../config/glossary.config';
import type { ReportQuery, TrialBalance } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { LedgerContextService } from '../../services/ledger-context.service';
import { formatAmount, formatMoney } from '../../utils/ledger-format.util';

/** Balanza de comprobación. Cada cuenta abre su auxiliar. */
@Component({
  selector: 'app-trial-balance',
  imports: [ListPagerComponent, SpinnerComponent, StatStripComponent, ReportPeriodComponent, TermInfoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trial-balance.component.html',
  styleUrl: './trial-balance.component.scss',
})
export class TrialBalanceComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly dialog = inject(MatDialog);
  readonly context = inject(LedgerContextService);

  readonly formatAmount = formatAmount;
  /** Desde enero en lugar de solo el mes. */
  readonly fromJanuary = signal(false);
  readonly showDetail = signal(true);
  readonly trial = signal<TrialBalance | null>(null);
  readonly loading = signal(false);
  readonly exporting = signal(false);

  readonly rows = computed(() => (this.trial()?.rows ?? []).filter((row) => this.showDetail() || row.level === 0));
  readonly pager = new LocalPager(this.rows);
  readonly stats = computed<StatStripItem[]>(() => {
    const trial = this.trial();
    const difference = Math.round(((trial?.debit_balance ?? 0) - (trial?.credit_balance ?? 0)) * 100) / 100;
    return withInfo([
      { key: 'debit', label: 'Cargos', amount: formatMoney(trial?.debit ?? 0), clickable: false },
      { key: 'credit', label: 'Abonos', amount: formatMoney(trial?.credit ?? 0), clickable: false },
      { key: 'debit_balance', label: 'Saldos deudores', amount: formatMoney(trial?.debit_balance ?? 0), clickable: false },
      {
        key: 'credit_balance',
        label: 'Saldos acreedores',
        amount: formatMoney(trial?.credit_balance ?? 0),
        meta: difference ? `No cuadra por ${formatMoney(Math.abs(difference))}` : 'La balanza cuadra',
        tone: difference ? 'late' : 'good',
        clickable: false,
      },
    ]);
  });

  private readonly query = computed<ReportQuery>(() => {
    const [year, month] = this.context.period().split('-').map(Number);
    return {
      year,
      from_month: this.fromJanuary() ? 1 : month,
      to_month: month,
      drafts: this.context.drafts() ? '1' : '0',
    };
  });
  private request?: Subscription;

  constructor() {
    effect(() => {
      this.context.fiscalId();
      this.context.revision();
      this.query();
      untracked(() => this.load());
    });
  }

  openAccount(accountId: string | null): void {
    if (!accountId) return;
    const query = this.query();
    this.dialog.open(AccountMovementsDialogComponent, {
      width: '1080px',
      maxWidth: '95vw',
      autoFocus: false,
      data: {
        context: this.context,
        accountId,
        year: query.year,
        fromMonth: query.from_month,
        toMonth: query.to_month,
        drafts: this.context.drafts(),
      },
    });
  }

  excel(): void {
    this.exporting.set(true);
    this.api.reportExcel('trial-balance', this.context.fiscalId(), this.query()).subscribe({
      next: () => this.exporting.set(false),
      error: (error) => {
        this.exporting.set(false);
        this.context.showError(error, 'No se pudo descargar el Excel');
      },
    });
  }

  private load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.request = this.api.trialBalance(this.context.fiscalId(), this.query()).subscribe({
      next: (trial) => {
        this.trial.set(trial);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.context.showError(error, 'No se pudo cargar la balanza');
      },
    });
  }
}
