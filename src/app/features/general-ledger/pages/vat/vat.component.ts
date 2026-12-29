import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
import { StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { AccountMovementsDialogComponent } from '../../components/account-movements-dialog/account-movements-dialog.component';
import { ReportPeriodComponent } from '../../components/report-period/report-period.component';
import { TermInfoComponent } from '../../components/term-info/term-info.component';
import { withInfo } from '../../config/glossary.config';
import type { VatSummary } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { LedgerContextService } from '../../services/ledger-context.service';
import { formatAmount, formatMoney, monthName, periodLabel } from '../../utils/ledger-format.util';

/** IVA de cada mes: lo cobrado a clientes menos lo pagado a proveedores. */
@Component({
  selector: 'app-ledger-vat',
  imports: [SpinnerComponent, StatStripComponent, ReportPeriodComponent, TermInfoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vat.component.html',
  styleUrl: './vat.component.scss',
})
export class VatComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly dialog = inject(MatDialog);
  readonly context = inject(LedgerContextService);

  readonly formatAmount = formatAmount;
  readonly monthName = monthName;
  readonly summary = signal<VatSummary | null>(null);
  readonly loading = signal(false);

  private readonly year = computed(() => Number(this.context.period().slice(0, 4)));
  readonly selected = computed(() => Number(this.context.period().slice(5)) - 1);
  readonly stats = computed<StatStripItem[]>(() => {
    const month = this.summary()?.months[this.selected()];
    const difference = month?.difference ?? 0;
    const meta = periodLabel(this.context.period());
    return withInfo([
      { key: 'collected', label: 'IVA cobrado', amount: formatMoney(month?.collected ?? 0), meta, clickable: false },
      { key: 'paid', label: 'IVA pagado', amount: formatMoney(month?.paid ?? 0), meta, clickable: false },
      {
        key: 'difference',
        label: difference < 0 ? 'IVA a favor' : 'IVA a cargo',
        amount: formatMoney(Math.abs(difference)),
        meta,
        tone: difference < 0 ? 'good' : undefined,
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
      this.context.drafts();
      untracked(() => this.load());
    });
  }

  select(period: string): void {
    this.context.period.set(period);
  }

  openAccount(accountId: string | undefined, month: number): void {
    if (!accountId) return;
    this.dialog.open(AccountMovementsDialogComponent, {
      width: '1080px',
      maxWidth: '95vw',
      autoFocus: false,
      data: {
        context: this.context,
        accountId,
        year: this.year(),
        fromMonth: month + 1,
        toMonth: month + 1,
        drafts: this.context.drafts(),
      },
    });
  }

  private load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.request = this.api.vat(this.context.fiscalId(), this.year(), this.context.drafts()).subscribe({
      next: (summary) => {
        this.summary.set(summary);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.context.showError(error, 'No se pudo cargar el IVA');
      },
    });
  }
}
