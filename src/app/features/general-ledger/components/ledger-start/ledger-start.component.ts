import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { CostMethod, PartyAccounts } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { LedgerContextService } from '../../services/ledger-context.service';

/** Primer uso: tres decisiones y se crean el catálogo y las reglas. */
@Component({
  selector: 'app-ledger-start',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ledger-start.component.html',
  styleUrl: './ledger-start.component.scss',
})
export class LedgerStartComponent {
  private readonly api = inject(GeneralLedgerService);
  readonly context = inject(LedgerContextService);

  readonly costMethod = signal<CostMethod>('purchases');
  readonly partyAccounts = signal<PartyAccounts>('individual');
  readonly numbering = signal<'month' | 'year'>('month');
  readonly saving = signal(false);

  start(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.api
      .start(this.context.fiscalId(), {
        cost_method: this.costMethod(),
        customer_accounts: this.partyAccounts(),
        vendor_accounts: this.partyAccounts(),
        numbering: this.numbering(),
      })
      .subscribe({
        next: (settings) => this.context.started(settings),
        error: (error) => {
          this.saving.set(false);
          this.context.showError(error, 'No se pudo iniciar la contabilidad');
        },
      });
  }
}
