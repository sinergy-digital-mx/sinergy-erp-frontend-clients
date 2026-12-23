import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Info, LucideAngularModule } from 'lucide-angular';
import { recommendedCost, regimeName, type StartHelpTopic } from '../../config/start-help.config';
import type { CostMethod, PartyAccounts } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { LedgerContextService } from '../../services/ledger-context.service';
import { LedgerHelpDialogComponent } from '../ledger-help-dialog/ledger-help-dialog.component';

/** Primer uso: tres decisiones y se crean el catálogo y las reglas. */
@Component({
  selector: 'app-ledger-start',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ledger-start.component.html',
  styleUrl: './ledger-start.component.scss',
})
export class LedgerStartComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly dialog = inject(MatDialog);
  readonly context = inject(LedgerContextService);

  readonly Info = Info;
  /** Al cambiar de razón social este componente se vuelve a crear. */
  readonly regime = regimeName(this.context.fiscal());
  readonly recommended = recommendedCost(this.context.fiscal());
  readonly costMethod = signal<CostMethod>(this.recommended);
  readonly partyAccounts = signal<PartyAccounts>('individual');
  readonly numbering = signal<'month' | 'year'>('month');
  readonly saving = signal(false);

  openHelp(topic: StartHelpTopic): void {
    this.dialog.open(LedgerHelpDialogComponent, { width: '620px', maxWidth: '95vw', autoFocus: false, data: topic });
  }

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
