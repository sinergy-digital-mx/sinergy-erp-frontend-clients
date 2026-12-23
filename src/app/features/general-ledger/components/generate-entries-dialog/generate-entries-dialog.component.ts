import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { RULES } from '../../config/labels.config';
import type { PendingSummary, RuleKey } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { formatDay, formatMoney, periodLabel } from '../../utils/ledger-format.util';

export interface GenerateEntriesData {
  fiscalId: string;
  period: string;
  pending: PendingSummary;
  drafts: number;
  canGenerate: boolean;
}

/** Qué falta por contabilizar en el mes, qué pólizas saldrían y qué documentos necesitan atención. */
@Component({
  selector: 'app-generate-entries-dialog',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './generate-entries-dialog.component.html',
  styleUrl: './generate-entries-dialog.component.scss',
})
export class GenerateEntriesDialogComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly toast = inject(ToastService);
  private readonly dialogRef = inject(MatDialogRef<GenerateEntriesDialogComponent, boolean>);
  readonly data = inject<GenerateEntriesData>(MAT_DIALOG_DATA);

  readonly X = X;
  readonly rules = RULES;
  readonly formatDay = formatDay;
  readonly formatMoney = formatMoney;
  readonly period = periodLabel(this.data.period);
  readonly tab = signal<'rules' | 'issues'>('rules');
  readonly saving = signal(false);
  readonly selected = signal(
    new Set<RuleKey>(
      // Con borradores se incluyen todas: así también se rehacen con los datos de hoy.
      this.data.pending.rules.filter((rule) => rule.documents || this.data.drafts).map((rule) => rule.key),
    ),
  );
  readonly entries = computed(() =>
    this.data.pending.rules
      .filter((rule) => this.selected().has(rule.key))
      .reduce((total, rule) => total + rule.entries, 0),
  );

  constructor() {
    this.dialogRef.addPanelClass('acc-modal-panel');
  }

  toggle(key: RuleKey): void {
    this.selected.update((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  close(): void {
    this.dialogRef.close(false);
  }

  generate(): void {
    if (this.saving() || !this.selected().size) return;
    this.saving.set(true);
    this.api.generate(this.data.fiscalId, this.data.period, [...this.selected()]).subscribe({
      next: (result) => {
        this.toast.success(
          result.entries
            ? `${result.entries} borradores con ${result.documents} documentos`
            : 'No había documentos por contabilizar',
        );
        this.dialogRef.close(true);
      },
      error: (error) => {
        this.saving.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudieron generar las pólizas'));
      },
    });
  }
}
