import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ListPagerComponent, LocalPager } from '../../../../core/components/list-page';
import { MatDialog } from '@angular/material/dialog';
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, LucideAngularModule } from 'lucide-angular';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { AccountDialogComponent } from '../../components/account-dialog/account-dialog.component';
import { AccountMovementsDialogComponent } from '../../components/account-movements-dialog/account-movements-dialog.component';
import { TermInfoComponent } from '../../components/term-info/term-info.component';
import { ACCOUNT_TYPES, STATEMENT_SECTIONS } from '../../config/labels.config';
import type { AccountType, LedgerAccount } from '../../models/general-ledger.model';
import { LedgerContextService } from '../../services/ledger-context.service';
import { type AccountFold, accountRows } from '../../utils/account-tree.util';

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

  readonly icons = { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown };
  readonly types = ACCOUNT_TYPES;
  readonly typeOptions = Object.entries(ACCOUNT_TYPES) as Array<[AccountType, string]>;
  readonly sections = STATEMENT_SECTIONS;
  readonly search = signal('');
  readonly type = signal<AccountType | ''>('');
  /** Cuenta principal elegida; vacía = todas. */
  readonly root = signal('');
  private readonly fold = signal<AccountFold>('auto');
  private readonly toggled = signal<ReadonlySet<string>>(new Set());

  readonly roots = computed(() => {
    const ids = new Set(this.context.accounts().map((account) => account.id));
    return this.context
      .accounts()
      .filter((account) => (!account.parent_id || !ids.has(account.parent_id)) && (!this.type() || account.type === this.type()));
  });
  readonly rows = computed(() =>
    accountRows(this.context.accounts(), {
      search: this.search(),
      type: this.type(),
      root: this.root(),
      fold: this.fold(),
      toggled: this.toggled(),
    }),
  );
  /** Al buscar todo sale abierto: no hay nada que cerrar. */
  readonly canFold = computed(() => !this.search().trim() && this.rows().some((row) => row.children));
  readonly anyOpen = computed(() => this.rows().some((row) => row.expanded));

  readonly pager = new LocalPager(this.rows);

  constructor() {
    effect(() => {
      this.search();
      this.type();
      this.root();
      this.context.fiscalId();
      untracked(() => this.pager.first());
    });
    effect(() => {
      const accounts = this.context.accounts();
      untracked(() => {
        if (accounts.length && this.root() && !this.roots().some((account) => account.id === this.root())) this.root.set('');
      });
    });
  }

  setType(type: AccountType | ''): void {
    this.type.set(type);
    if (!this.roots().some((account) => account.id === this.root())) this.root.set('');
  }

  foldAll(): void {
    this.fold.set(this.anyOpen() ? 'closed' : 'open');
    this.toggled.set(new Set());
    this.pager.first();
  }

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
