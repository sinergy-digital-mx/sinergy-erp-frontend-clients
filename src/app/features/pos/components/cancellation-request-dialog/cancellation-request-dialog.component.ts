import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Observable } from 'rxjs';
import { LucideAngularModule, X } from 'lucide-angular';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { CancellationTarget, PosCancellationsService } from '../../services/pos-cancellations.service';

export interface CancellationRequestDialogData {
  target: CancellationTarget;
  folio: string;
}

/** Solicitar cancelación: motivo y se manda a Caja para que un gerente la autorice. */
@Component({
  selector: 'app-cancellation-request-dialog',
  standalone: true,
  imports: [FormsModule, LucideAngularModule],
  templateUrl: './cancellation-request-dialog.component.html',
  styleUrl: './cancellation-request-dialog.component.scss',
})
export class CancellationRequestDialogComponent {
  readonly X = X;
  readonly data = inject<CancellationRequestDialogData>(MAT_DIALOG_DATA);
  readonly reason = signal('');
  readonly error = signal('');
  readonly saving = signal(false);

  private readonly dialogRef = inject<MatDialogRef<CancellationRequestDialogComponent, boolean>>(MatDialogRef);
  private readonly service = inject(PosCancellationsService);

  /** Devuelve `true` si la solicitud se mandó. */
  static open(dialog: MatDialog, data: CancellationRequestDialogData): Observable<boolean | undefined> {
    return dialog
      .open<CancellationRequestDialogComponent, CancellationRequestDialogData, boolean>(CancellationRequestDialogComponent, {
        width: '440px',
        maxWidth: '95vw',
        panelClass: 'pos-dialog-panel',
        data,
      })
      .afterClosed();
  }

  close(): void {
    if (!this.saving()) this.dialogRef.close();
  }

  send(): void {
    if (this.saving()) return;
    const reason = this.reason().trim();
    if (reason.length < 3) {
      this.error.set('Escribe el motivo de la cancelación.');
      return;
    }
    this.saving.set(true);
    this.service.request(this.data.target, reason).subscribe({
      next: () => this.dialogRef.close(true),
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(resolveHttpErrorMessage(error, 'No se pudo mandar la solicitud'));
      },
    });
  }
}
