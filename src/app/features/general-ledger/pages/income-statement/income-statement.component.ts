import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ChevronLeft, ChevronRight, LucideAngularModule } from 'lucide-angular';
import { Subscription } from 'rxjs';
import { StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { AccountMovementsDialogComponent } from '../../components/account-movements-dialog/account-movements-dialog.component';
import { TermInfoComponent } from '../../components/term-info/term-info.component';
import { withInfo } from '../../config/glossary.config';
import type { IncomeStatement, StatementLine } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { LedgerContextService } from '../../services/ledger-context.service';
import { formatMoney, formatWhole, monthName, monthsWithData, percentOf, sum } from '../../utils/ledger-format.util';

/** Estado de resultados por mes. Cada importe de cuenta abre los movimientos que lo forman. */
@Component({
  selector: 'app-income-statement',
  imports: [LucideAngularModule, SpinnerComponent, StatStripComponent, TermInfoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './income-statement.component.html',
  styleUrl: './income-statement.component.scss',
})
export class IncomeStatementComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly dialog = inject(MatDialog);
  readonly context = inject(LedgerContextService);

  readonly icons = { ChevronLeft, ChevronRight };
  readonly formatWhole = formatWhole;
  readonly formatMoney = formatMoney;
  readonly percentOf = percentOf;
  readonly monthName = monthName;
  readonly sum = sum;

  readonly year = signal(Number(this.context.period().slice(0, 4)));
  readonly drafts = this.context.drafts;
  readonly showAccounts = signal(true);
  /** Mes de la vista de celular; null = todo el año. */
  readonly month = signal<number | null>(null);
  readonly statement = signal<IncomeStatement | null>(null);
  readonly loading = signal(false);
  readonly exporting = signal(false);

  readonly months = computed(() =>
    monthsWithData(this.statement()?.lines ?? [], Number(this.context.period().slice(5)) - 1),
  );
  readonly lines = computed(() =>
    (this.statement()?.lines ?? []).filter((line) => this.showAccounts() || line.kind !== 'account'),
  );
  readonly hasData = computed(() => !!this.statement()?.lines.some((line) => line.months.some((value) => value)));
  readonly draftCount = computed(() => sum((this.statement()?.months ?? []).map((month) => month.drafts)));
  /** Meses con ventas y sin costo: la utilidad se vería más alta de lo que es. */
  readonly withoutCost = computed(() => {
    const cost = this.find('cost')?.months ?? [];
    return this.months()
      .filter((index) => this.netSales()[index] > 0 && !cost[index])
      .map((index) => monthName(index));
  });
  readonly netSales = computed(() => this.find('net_sales')?.months ?? []);
  readonly stats = computed<StatStripItem[]>(() => {
    const sales = this.total('net_sales');
    const margin = (key: string) => `${percentOf(this.total(key), sales)} de las ventas`;
    return withInfo([
      { key: 'net_sales', label: 'Ventas netas', amount: formatMoney(sales), meta: this.versus('net_sales'), clickable: false },
      { key: 'gross_profit', label: 'Utilidad bruta', amount: formatMoney(this.total('gross_profit')), meta: margin('gross_profit'), clickable: false },
      { key: 'operating_expenses', label: 'Gastos de operación', amount: formatMoney(this.total('operating_expenses')), meta: margin('operating_expenses'), clickable: false },
      {
        key: 'net_profit',
        label: 'Utilidad neta',
        amount: formatMoney(this.total('net_profit')),
        meta: margin('net_profit'),
        tone: this.total('net_profit') < 0 ? 'late' : 'good',
        clickable: false,
      },
    ]);
  });

  private request?: Subscription;

  constructor() {
    effect(() => {
      this.context.fiscalId();
      this.context.revision();
      this.year();
      this.drafts();
      untracked(() => this.load());
    });
  }

  move(years: number): void {
    this.month.set(null);
    this.year.update((year) => year + years);
  }

  lineTotal(line: StatementLine): number {
    const month = this.month();
    return month === null ? sum(line.months) : line.months[month];
  }

  salesBase(): number {
    const month = this.month();
    return month === null ? sum(this.netSales()) : (this.netSales()[month] ?? 0);
  }

  openAccount(line: StatementLine, month: number | null): void {
    if (!line.account_id) return;
    this.dialog.open(AccountMovementsDialogComponent, {
      width: '980px',
      maxWidth: '95vw',
      autoFocus: false,
      data: {
        context: this.context,
        accountId: line.account_id,
        year: this.year(),
        fromMonth: month === null ? 1 : month + 1,
        toMonth: month === null ? 12 : month + 1,
        drafts: this.drafts(),
      },
    });
  }

  excel(): void {
    this.exporting.set(true);
    this.api.statementExcel(this.context.fiscalId(), this.year(), this.drafts()).subscribe({
      next: () => this.exporting.set(false),
      error: (error) => {
        this.exporting.set(false);
        this.context.showError(error, 'No se pudo descargar el Excel');
      },
    });
  }

  private find(key: string): StatementLine | undefined {
    return this.statement()?.lines.find((line) => line.key === key);
  }

  private total(key: string): number {
    return sum(this.find(key)?.months ?? []);
  }

  private versus(key: string): string {
    const previous = sum(this.statement()?.previous_year.find((line) => line.key === key)?.months ?? []);
    if (!previous) return `Año ${this.year()}`;
    const change = ((this.total(key) - previous) / Math.abs(previous)) * 100;
    return `${change >= 0 ? '+' : ''}${change.toFixed(1)}% contra ${this.year() - 1}`;
  }

  private load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.request = this.api.incomeStatement(this.context.fiscalId(), this.year(), this.drafts()).subscribe({
      next: (statement) => {
        this.statement.set(statement);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.context.showError(error, 'No se pudo cargar el estado de resultados');
      },
    });
  }
}
