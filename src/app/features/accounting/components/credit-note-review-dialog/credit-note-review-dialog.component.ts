import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Observable } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { parseApiDateTime } from '../../../../core/utils/api-datetime.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { CreditNote, creditNoteReasonLabel, CreditNoteRequest } from '../../models/credit-note.model';
import { CreditNoteService } from '../../services/credit-note.service';

export interface CreditNoteReviewData {
  note: CreditNoteRequest | CreditNote;
  /** Puede timbrar o quitar. */
  canStamp: boolean;
}

export function openCreditNoteReview(dialog: MatDialog, data: CreditNoteReviewData): Observable<boolean | undefined> {
  return dialog
    .open<CreditNoteReviewDialogComponent, CreditNoteReviewData, boolean>(CreditNoteReviewDialogComponent, { data, autoFocus: false })
    .afterClosed();
}

/** Qué lleva la nota, quién la pidió y quién la autorizó; aquí se autoriza, se timbra o se quita. */
@Component({
  selector: 'app-credit-note-review-dialog',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './credit-note-review-dialog.component.html',
  styleUrl: './credit-note-review-dialog.component.scss',
})
export class CreditNoteReviewDialogComponent {
  readonly data = inject<CreditNoteReviewData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<CreditNoteReviewDialogComponent, boolean>);
  private readonly api = inject(CreditNoteService);
  private readonly toast = inject(ToastService);

  readonly note = this.data.note;
  readonly request = 'status' in this.note ? this.note : null;
  readonly stamped = 'folio' in this.note ? this.note : null;
  readonly reason = this.stamped?.reason_text ?? creditNoteReasonLabel(this.note.reason_code);
  readonly day = parseApiDateTime;
  readonly rejecting = signal(false);
  readonly why = signal('');
  readonly saving = signal('');
  readonly error = signal('');

  approve(): void {
    this.run('approve', this.api.resolve(this.note.id, true), 'Autorizada. Cobranza ya la puede timbrar.');
  }

  reject(): void {
    if (!this.rejecting()) {
      this.rejecting.set(true);
      return;
    }
    if (!this.why().trim()) return;
    this.run('reject', this.api.resolve(this.note.id, false, this.why().trim()), 'No autorizada.');
  }

  stamp(): void {
    this.run('stamp', this.api.stamp(this.note.id), 'Nota timbrada.');
  }

  discard(): void {
    this.run('discard', this.api.discard(this.note.id), 'Se quitó la nota.');
  }

  private run(name: string, action: Observable<unknown>, done: string): void {
    if (this.saving()) return;
    this.saving.set(name);
    this.error.set('');
    action.subscribe({
      next: () => {
        this.toast.success(done);
        this.ref.close(true);
      },
      error: (error) => {
        this.saving.set('');
        this.error.set(resolveHttpErrorMessage(error, 'No se pudo completar'));
      },
    });
  }

  close(): void {
    this.ref.close(false);
  }
}
