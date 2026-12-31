import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import type { CampaignInput, RenderedEmail } from '../../models/bulk-email.model';
import { BulkEmailService } from '../../services/bulk-email.service';
import { EmailPreviewComponent } from '../email-preview/email-preview.component';

@Component({
  selector: 'app-preview-dialog',
  imports: [EmailPreviewComponent, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="acc-modal">
      <div class="acc-modal__head">
        <div class="acc-modal__heading"><h2 class="acc-modal__title">El correo, con datos de ejemplo</h2></div>
        <button type="button" class="acc-modal__close" aria-label="Cerrar" (click)="ref.close()"><lucide-icon [img]="X" [size]="18" /></button>
      </div>
      <div class="acc-modal__body"><app-email-preview [email]="email()" [mode]="data.content.mode" /></div>
    </div>
  `,
  styleUrl: '../launch-dialog/launch-dialog.component.scss',
})
export class PreviewDialogComponent {
  readonly ref = inject<MatDialogRef<PreviewDialogComponent>>(MatDialogRef);
  readonly X = X;
  readonly email = signal<RenderedEmail | null>(null);
  readonly data = inject<Pick<CampaignInput, 'subject' | 'preheader' | 'content'>>(MAT_DIALOG_DATA);

  constructor() {
    this.ref.addPanelClass('acc-modal-panel');
    const api = inject(BulkEmailService);
    const toast = inject(ToastService);
    api.preview(this.data).subscribe({
      next: (email) => this.email.set(email),
      error: (error) => toast.error(resolveHttpErrorMessage(error, 'No se pudo cargar el correo')),
    });
  }
}
