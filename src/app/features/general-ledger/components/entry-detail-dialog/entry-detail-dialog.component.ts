import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { Observable } from 'rxjs';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { ToastService } from '../../../../core/services/toast.service';
import { TermInfoComponent } from '../term-info/term-info.component';
import { ENTRY_STATUSES, ENTRY_TYPES, originOf } from '../../config/labels.config';
import type { EntryFile, LedgerEntryDetail } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import type { LedgerContextService } from '../../services/ledger-context.service';
import { formatDay, formatMoney } from '../../utils/ledger-format.util';
import { readBlobError } from '../../utils/read-blob-error.util';
import { printEntry } from '../../utils/print-entry.util';
import { EntryEditorDialogComponent } from '../entry-editor-dialog/entry-editor-dialog.component';

export interface EntryDetailData {
  id: string;
  context: LedgerContextService;
  closed: boolean;
  /** Pestaña con la que abre. */
  tab?: 'files';
}

/** Póliza con sus movimientos y los comprobantes que la respaldan. Cierra con true si algo cambió. */
@Component({
  selector: 'app-entry-detail-dialog',
  imports: [LucideAngularModule, SpinnerComponent, TermInfoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './entry-detail-dialog.component.html',
  styleUrl: './entry-detail-dialog.component.scss',
})
export class EntryDetailDialogComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly dialogRef = inject(MatDialogRef<EntryDetailDialogComponent, boolean>);
  readonly data = inject<EntryDetailData>(MAT_DIALOG_DATA);

  readonly X = X;
  readonly types = ENTRY_TYPES;
  readonly statuses = ENTRY_STATUSES;
  readonly originOf = originOf;
  readonly formatDay = formatDay;
  readonly formatMoney = formatMoney;
  readonly entry = signal<LedgerEntryDetail | null>(null);
  readonly tab = signal<'lines' | 'documents' | 'files'>(this.data.tab ?? 'lines');
  readonly files = signal<EntryFile[] | null>(null);
  readonly busy = signal(false);
  /** Acción que espera confirmación en el pie. */
  readonly asking = signal<'cancel' | 'remove' | null>(null);
  readonly reason = signal('');
  private changed = false;

  constructor() {
    this.dialogRef.addPanelClass('acc-modal-panel');
    this.dialogRef.disableClose = true;
    this.dialogRef.backdropClick().subscribe(() => this.close());
    this.dialogRef.keydownEvents().subscribe((event) => event.key === 'Escape' && this.close());
    this.api.entryFiles(this.data.id).subscribe({
      next: (files) => this.files.set(files),
      error: () => this.files.set([]),
    });
    this.api.entry(this.data.id).subscribe({
      next: (entry) => this.entry.set(entry),
      error: (error) => {
        this.data.context.showError(error, 'No se pudo abrir la póliza');
        this.dialogRef.close(false);
      },
    });
  }

  addFiles(entry: LedgerEntryDetail, input: HTMLInputElement): void {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    this.run(this.api.addEntryFiles(entry.id, files), 'No se pudo guardar el comprobante', (saved) => {
      this.changed = true;
      this.files.set(saved);
    });
  }

  openFile(file: EntryFile): void {
    this.run(this.api.entryFile(file.id), 'No se pudo descargar', () => undefined);
  }

  removeFile(file: EntryFile): void {
    if (!window.confirm(`¿Borrar ${file.file_name}? No se puede recuperar.`)) return;
    this.run(this.api.removeEntryFile(file.id), 'No se pudo borrar', () => {
      this.changed = true;
      this.files.update((files) => (files ?? []).filter((row) => row.id !== file.id));
    });
  }

  close(): void {
    this.dialogRef.close(this.changed);
  }

  edit(entry: LedgerEntryDetail): void {
    this.dialog
      .open(EntryEditorDialogComponent, {
        width: '1080px',
        maxWidth: '95vw',
        autoFocus: false,
        disableClose: true,
        data: { context: this.data.context, entry },
      })
      .afterClosed()
      .subscribe((saved: LedgerEntryDetail | undefined) => saved && this.apply(saved));
  }

  post(entry: LedgerEntryDetail): void {
    this.run(this.api.post(entry.fiscal_configuration_id, [entry.id]), 'No se pudo contabilizar', () => {
      this.toast.success('Póliza contabilizada');
      this.changed = true;
      this.close();
    });
  }

  remove(entry: LedgerEntryDetail): void {
    this.run(this.api.remove(entry.id), 'No se pudo eliminar el borrador', () => {
      this.toast.success('Borrador eliminado');
      this.changed = true;
      this.close();
    });
  }

  cancel(entry: LedgerEntryDetail): void {
    const reason = this.reason().trim();
    if (reason.length < 3) return;
    this.run(this.api.cancel(entry.id, reason), 'No se pudo cancelar la póliza', (result) => {
      this.toast.success('Póliza cancelada. Sus documentos se pueden volver a contabilizar');
      this.asking.set(null);
      this.apply(result);
    });
  }

  repeat(entry: LedgerEntryDetail): void {
    const repeat = !entry.repeat_monthly;
    this.run(this.api.setRepeat(entry.id, repeat), 'No se pudo cambiar', (result) => {
      this.toast.success(repeat ? 'Cada mes saldrá una copia en borrador' : 'Ya no se repetirá');
      this.apply(result);
    });
  }

  excel(entry: LedgerEntryDetail): void {
    this.run(
      this.api.entriesExcel(entry.fiscal_configuration_id, entry.period, entry.id),
      'No se pudo descargar el Excel',
      () => undefined,
    );
  }

  print(entry: LedgerEntryDetail): void {
    const fiscal = this.data.context.fiscal();
    if (!printEntry(entry, fiscal?.razon_social ?? '', fiscal?.rfc ?? '')) {
      this.toast.warning('El navegador bloqueó la ventana de impresión');
    }
  }

  private apply(entry: LedgerEntryDetail): void {
    this.changed = true;
    this.entry.set(entry);
  }

  private run<T>(request: Observable<T>, fallback: string, done: (result: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: (result) => {
        this.busy.set(false);
        done(result);
      },
      error: async (error) => {
        this.busy.set(false);
        this.data.context.showError(await readBlobError(error), fallback);
      },
    });
  }
}
