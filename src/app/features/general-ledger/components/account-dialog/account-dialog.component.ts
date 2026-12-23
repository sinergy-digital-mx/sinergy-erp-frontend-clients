import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { ToastService } from '../../../../core/services/toast.service';
import { ACCOUNT_TYPES, STATEMENT_SECTIONS } from '../../config/labels.config';
import type { AccountType, LedgerAccount, LedgerAccountInput, StatementSection } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import type { LedgerContextService } from '../../services/ledger-context.service';

const SECTIONS_BY_TYPE: Partial<Record<AccountType, StatementSection[]>> = {
  income: ['revenue', 'returns', 'financial_income', 'other_income'],
  cost: ['cost'],
  expense: ['operating_expenses', 'financial_expenses', 'other_expenses', 'income_tax'],
};

@Component({
  selector: 'app-account-dialog',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './account-dialog.component.html',
  styleUrl: './account-dialog.component.scss',
})
export class AccountDialogComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly toast = inject(ToastService);
  private readonly dialogRef = inject(MatDialogRef<AccountDialogComponent, boolean>);
  readonly data = inject<{ context: LedgerContextService; account?: LedgerAccount }>(MAT_DIALOG_DATA);

  readonly X = X;
  readonly types = Object.entries(ACCOUNT_TYPES) as Array<[AccountType, string]>;
  readonly sectionLabels = STATEMENT_SECTIONS;
  readonly form = signal<LedgerAccountInput>(this.initial());
  readonly saving = signal(false);

  readonly parents = computed(() =>
    this.data.context.accounts().filter((account) => !account.party_type && account.id !== this.data.account?.id),
  );
  readonly sections = computed(() => SECTIONS_BY_TYPE[this.form().type] ?? []);
  readonly valid = computed(() => {
    const form = this.form();
    return !!form.code.trim() && !!form.name.trim() && (!this.sections().length || !!form.statement_section);
  });

  constructor() {
    this.dialogRef.addPanelClass('acc-modal-panel');
  }

  set<K extends keyof LedgerAccountInput>(field: K, value: LedgerAccountInput[K]): void {
    this.form.update((form) => ({ ...form, [field]: value }));
  }

  setType(type: AccountType): void {
    const sections = SECTIONS_BY_TYPE[type];
    this.form.update((form) => ({
      ...form,
      type,
      nature: ['asset', 'cost', 'expense'].includes(type) ? 'debit' : 'credit',
      statement_section: sections?.[0] ?? null,
    }));
  }

  /** Una cuenta nueva toma el tipo de la que la agrupa. */
  setParent(id: string): void {
    const parent = this.data.context.accounts().find((account) => account.id === id);
    this.form.update((form) => ({
      ...form,
      parent_id: id || null,
      ...(parent && !this.data.account
        ? {
            type: parent.type,
            nature: parent.nature,
            statement_section: parent.statement_section,
            sat_code: parent.sat_code,
            code: form.code || `${parent.code}-`,
          }
        : {}),
    }));
  }

  close(): void {
    this.dialogRef.close(false);
  }

  save(): void {
    if (this.saving() || !this.valid()) return;
    this.saving.set(true);
    const form = this.form();
    this.api
      .saveAccount(
        this.data.context.fiscalId(),
        { ...form, code: form.code.trim(), name: form.name.trim(), sat_code: form.sat_code?.trim() || null },
        this.data.account?.id,
      )
      .subscribe({
        next: () => {
          this.toast.success('Cuenta guardada');
          this.dialogRef.close(true);
        },
        error: (error) => {
          this.saving.set(false);
          this.data.context.showError(error, 'No se pudo guardar la cuenta');
        },
      });
  }

  private initial(): LedgerAccountInput {
    const account = this.data.account;
    return {
      parent_id: account?.parent_id ?? null,
      code: account?.code ?? '',
      name: account?.name ?? '',
      type: account?.type ?? 'expense',
      nature: account?.nature ?? 'debit',
      statement_section: account ? account.statement_section : 'operating_expenses',
      sat_code: account?.sat_code ?? null,
      is_postable: account ? !!account.is_postable : true,
      is_active: account ? !!account.is_active : true,
    };
  }
}
