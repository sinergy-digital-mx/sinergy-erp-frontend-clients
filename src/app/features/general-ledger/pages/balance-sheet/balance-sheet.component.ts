import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
import { StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { AccountMovementsDialogComponent } from '../../components/account-movements-dialog/account-movements-dialog.component';
import { ReportPeriodComponent } from '../../components/report-period/report-period.component';
import { TermInfoComponent } from '../../components/term-info/term-info.component';
import { withInfo } from '../../config/glossary.config';
import type { BalanceSheet, BalanceSheetGroup, ReportQuery } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { LedgerContextService } from '../../services/ledger-context.service';
import { formatAmount, formatMoney, sum } from '../../utils/ledger-format.util';

/** Balance general al cierre del mes: lo que se tiene, lo que se debe y el capital. */
@Component({
  selector: 'app-balance-sheet',
  imports: [SpinnerComponent, StatStripComponent, ReportPeriodComponent, TermInfoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './balance-sheet.component.html',
  styleUrl: './balance-sheet.component.scss',
})
export class BalanceSheetComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly dialog = inject(MatDialog);
  readonly context = inject(LedgerContextService);

  readonly formatAmount = formatAmount;
  readonly showDetail = signal(true);
  readonly sheet = signal<BalanceSheet | null>(null);
  readonly loading = signal(false);
  readonly exporting = signal(false);

  readonly sides = computed(() => {
    const sheet = this.sheet();
    const groups = (sheet?.groups ?? []).map((group) => ({
      ...group,
      lines: group.lines.filter((line) => this.showDetail() || line.level === 0),
    }));
    const isAsset = (group: BalanceSheetGroup) => group.key.endsWith('assets');
    return [
      { total: 'Total activo', amount: sheet?.assets ?? 0, groups: groups.filter(isAsset) },
      {
        total: 'Total pasivo y capital',
        amount: sum([sheet?.liabilities ?? 0, sheet?.equity ?? 0]),
        groups: groups.filter((group) => !isAsset(group)),
      },
    ];
  });
  readonly stats = computed<StatStripItem[]>(() => {
    const sheet = this.sheet();
    const difference = sum([sheet?.assets ?? 0, -(sheet?.liabilities ?? 0), -(sheet?.equity ?? 0)]);
    return withInfo([
      { key: 'assets', label: 'Activo', amount: formatMoney(sheet?.assets ?? 0), meta: 'Lo que tiene la empresa', clickable: false },
      { key: 'liabilities', label: 'Pasivo', amount: formatMoney(sheet?.liabilities ?? 0), meta: 'Lo que debe', clickable: false },
      {
        key: 'equity',
        label: 'Capital',
        amount: formatMoney(sheet?.equity ?? 0),
        meta: difference ? `No cuadra por ${formatMoney(Math.abs(difference))}` : 'El balance cuadra',
        tone: difference ? 'late' : 'good',
        clickable: false,
      },
    ]);
  });

  private readonly query = computed<ReportQuery>(() => {
    const [year, month] = this.context.period().split('-').map(Number);
    return { year, from_month: 1, to_month: month, drafts: this.context.drafts() ? '1' : '0' };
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
    this.api.reportExcel('balance-sheet', this.context.fiscalId(), this.query()).subscribe({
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
    this.request = this.api.balanceSheet(this.context.fiscalId(), this.query()).subscribe({
      next: (sheet) => {
        this.sheet.set(sheet);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.context.showError(error, 'No se pudo cargar el balance general');
      },
    });
  }
}
