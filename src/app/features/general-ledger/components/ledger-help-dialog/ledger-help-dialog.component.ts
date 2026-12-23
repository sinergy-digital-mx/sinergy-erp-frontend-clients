import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { START_HELP, type StartHelpTopic } from '../../config/start-help.config';

/** Explica una de las decisiones de la pantalla inicial. Solo lectura. */
@Component({
  selector: 'app-ledger-help-dialog',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ledger-help-dialog.component.html',
  styleUrl: './ledger-help-dialog.component.scss',
})
export class LedgerHelpDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<LedgerHelpDialogComponent>);
  readonly X = X;
  readonly help = START_HELP[inject<StartHelpTopic>(MAT_DIALOG_DATA)];

  constructor() {
    this.dialogRef.addPanelClass('acc-modal-panel');
  }

  close(): void {
    this.dialogRef.close();
  }
}
