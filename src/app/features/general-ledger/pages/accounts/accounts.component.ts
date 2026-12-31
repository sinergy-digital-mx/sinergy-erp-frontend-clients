import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ListPagerComponent, LocalPager } from '../../../../core/components/list-page';
import { MatDialog } from '@angular/material/dialog';
import { ChevronDown, ChevronRight, LucideAngularModule } from 'lucide-angular';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { AccountDialogComponent } from '../../components/account-dialog/account-dialog.component';
import { AccountMovementsDialogComponent } from '../../components/account-movements-dialog/account-movements-dialog.component';
import { TermInfoComponent } from '../../components/term-info/term-info.component';
import { ACCOUNT_TYPES, STATEMENT_SECTIONS } from '../../config/labels.config';
import type { AccountType, LedgerAccount } from '../../models/general-ledger.model';
import { LedgerContextService } from '../../services/ledger-context.service';
import { accountRows } from '../../utils/account-tree.util';

@Component({
  selector: 'app-ledger-accounts',
  imports: [ListPagerComponent, LucideAngularModule, SearchComponent, TermInfoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './accounts.component.html',
  styleUrl: './accounts.component.scss',
})
export class AccountsComponent {
  private readonly dialog = inject(MatDialog);
  readonly context = inject(LedgerContextService);

  readonly icons = { ChevronDown, ChevronRight };
  readonly types = ACCOUNT_TYPES;
  readonly typeOptions = Object.entries(ACCOUNT_TYPES) as Array<[AccountType, string]>;
  readonly sections = STATEMENT_SECTIONS;
  readonly search = signal('');
  readonly type = signal<AccountType | ''>('');
  private readonly toggled = signal<ReadonlySet<string>>(new Set());

  readonly rows = computed(() =>
    accountRows(this.context.accounts(), { search: this.search(), type: this.type(), toggled: this.toggled() }),
  );

  readonly pager = new LocalPager(this.rows);

  toggle(id: string, event: Event): void {
    event.stopPropagation();
    this.toggled.update((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  edit(account?: LedgerAccount): void {
    if (!this.context.canConfigure) {
      if (account) this.movements(account);
      return;
    }
    this.dialog
      .open(AccountDialogComponent, {
        width: '620px',
        maxWidth: '95vw',
        autoFocus: false,
        data: { context: this.context, account },
      })
      .afterClosed()
      .subscribe((saved) => saved && this.context.loadAccounts());
  }

  movements(account: LedgerAccount, event?: Event): void {
    event?.stopPropagation();
    this.dialog.open(AccountMovementsDialogComponent, {
      width: '980px',
      maxWidth: '95vw',
      autoFocus: false,
      data: {
        context: this.context,
        accountId: account.id,
        year: Number(this.context.period().slice(0, 4)),
        fromMonth: 1,
        toMonth: 12,
        drafts: true,
      },
    });
  }
}
