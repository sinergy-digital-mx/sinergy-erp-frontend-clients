import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, Plus, Trash2, X } from 'lucide-angular';
import { ENTRY_TYPES } from '../../config/labels.config';
import type { EntryInput, EntryType, LedgerEntryDetail } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import type { LedgerContextService } from '../../services/ledger-context.service';
import { formatMoney, sum } from '../../utils/ledger-format.util';
import { TermInfoComponent } from '../term-info/term-info.component';

export interface EntryEditorData {
  context: LedgerContextService;
  entry?: LedgerEntryDetail;
}

interface LineDraft {
  key: number;
  /** Lo que se ve en el campo: "código · nombre". */
  account: string;
  reference: string;
  description: string;
  debit: number;
  credit: number;
  billing_branch_id: string | null;
}

/** Captura y edición de borradores. Cierra con la póliza guardada. */
@Component({
  selector: 'app-entry-editor-dialog',
  imports: [LucideAngularModule, TermInfoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './entry-editor-dialog.component.html',
  styleUrl: './entry-editor-dialog.component.scss',
})
export class EntryEditorDialogComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly dialogRef = inject(MatDialogRef<EntryEditorDialogComponent, LedgerEntryDetail>);
  readonly data = inject<EntryEditorData>(MAT_DIALOG_DATA);

  readonly icons = { Plus, Trash2, X };
  readonly types = Object.entries(ENTRY_TYPES) as Array<[EntryType, string]>;
  readonly formatMoney = formatMoney;
  readonly accounts = computed(() =>
    this.data.context.postable().map((account) => ({ id: account.id, label: `${account.code} · ${account.name}` })),
  );
  private readonly idByLabel = computed(
    () =>
      new Map([
        // Las cuentas inactivas que ya usa la póliza se conservan.
        ...(this.data.entry?.lines ?? []).map((line): [string, string] => [
          `${line.account_code} · ${line.account_name}`,
          line.account_id,
        ]),
        ...this.accounts().map((account): [string, string] => [account.label, account.id]),
      ]),
  );

  readonly type = signal<EntryType>(this.data.entry?.type ?? 'journal');
  readonly date = signal(this.data.entry?.date.slice(0, 10) ?? this.initialDate());
  readonly concept = signal(this.data.entry?.concept ?? '');
  readonly lines = signal<LineDraft[]>(
    this.data.entry?.lines.map((line, index) => ({
      key: index,
      account: `${line.account_code} · ${line.account_name}`,
      reference: line.reference ?? '',
      description: line.description ?? '',
      debit: line.debit,
      credit: line.credit,
      billing_branch_id: line.billing_branch_id,
    })) ?? [this.blank(0), this.blank(1)],
  );
  readonly saving = signal(false);
  readonly tried = signal(false);

  readonly debit = computed(() => sum(this.lines().map((line) => line.debit)));
  readonly credit = computed(() => sum(this.lines().map((line) => line.credit)));
  readonly difference = computed(() => sum([this.debit(), -this.credit()]));
  readonly problem = computed(() => {
    if (!this.date()) return 'Falta la fecha';
    if (!this.concept().trim()) return 'Falta el concepto';
    if (this.lines().some((line) => !this.accountId(line))) return 'Elige una cuenta de la lista en cada movimiento';
    if (this.lines().some((line) => !line.debit && !line.credit)) return 'Cada movimiento lleva un cargo o un abono';
    if (this.lines().length < 2) return 'Se necesitan al menos dos movimientos';
    return '';
  });

  private nextKey = this.lines().length;

  constructor() {
    this.dialogRef.addPanelClass('acc-modal-panel');
  }

  accountId(line: LineDraft): string | undefined {
    return this.idByLabel().get(line.account.trim());
  }

  add(): void {
    // El renglón nuevo propone el importe que falta para cuadrar.
    const missing = this.difference();
    this.lines.update((lines) => [
      ...lines,
      { ...this.blank(this.nextKey++), debit: missing < 0 ? -missing : 0, credit: missing > 0 ? missing : 0 },
    ]);
  }

  removeLine(key: number): void {
    this.lines.update((lines) => lines.filter((line) => line.key !== key));
  }

  setText(key: number, field: 'account' | 'reference' | 'description', value: string): void {
    this.patch(key, { [field]: value });
  }

  setAmount(key: number, side: 'debit' | 'credit', value: string): void {
    const amount = Math.max(0, Math.round((Number(value) || 0) * 100) / 100);
    this.patch(key, side === 'debit' ? { debit: amount, ...(amount && { credit: 0 }) } : { credit: amount, ...(amount && { debit: 0 }) });
  }

  close(): void {
    this.dialogRef.close();
  }

  save(): void {
    this.tried.set(true);
    if (this.saving() || this.problem()) return;
    this.saving.set(true);
    const input: EntryInput = {
      type: this.type(),
      date: this.date(),
      concept: this.concept().trim(),
      lines: this.lines().map((line) => ({
        account_id: this.accountId(line)!,
        reference: line.reference.trim() || null,
        description: line.description.trim() || null,
        debit: line.debit,
        credit: line.credit,
        billing_branch_id: line.billing_branch_id,
      })),
    };
    this.api.saveEntry(this.data.context.fiscalId(), input, this.data.entry?.id).subscribe({
      next: (entry) => this.dialogRef.close(entry),
      error: (error) => {
        this.saving.set(false);
        this.data.context.showError(error, 'No se pudo guardar la póliza');
      },
    });
  }

  private patch(key: number, change: Partial<LineDraft>): void {
    this.lines.update((lines) => lines.map((line) => (line.key === key ? { ...line, ...change } : line)));
  }

  private blank(key: number): LineDraft {
    return { key, account: '', reference: '', description: '', debit: 0, credit: 0, billing_branch_id: null };
  }

  /** Hoy si es el mes abierto en pantalla; si no, el último día de ese mes. */
  private initialDate(): string {
    const today = formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
    const period = this.data.context.period();
    if (today.startsWith(period)) return today;
    const [year, month] = period.split('-').map(Number);
    return formatDate(new Date(year, month, 0), 'yyyy-MM-dd', 'en-US');
  }
}
