import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { BulkEmailService } from '../../services/bulk-email.service';

/** Manda la campaña a un solo correo para revisarla. */
@Component({
  selector: 'app-test-email-dialog',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="acc-modal" (submit)="$event.preventDefault(); send()">
      <div class="acc-modal__head">
        <div class="acc-modal__heading"><h2 class="acc-modal__title">Enviar prueba</h2></div>
        <button type="button" class="acc-modal__close" aria-label="Cerrar" (click)="ref.close()"><lucide-icon [img]="X" [size]="18" /></button>
      </div>
      <div class="acc-modal__body">
        <label class="field">
          <span>Correo</span>
          <input type="email" name="email" autocomplete="email" cdkFocusInitial [value]="email()" (input)="email.set($any($event.target).value)" />
          <small>Llega con datos de ejemplo y la palabra «[Prueba]» en el asunto.</small>
        </label>
      </div>
      <div class="acc-modal__foot">
        <button type="button" class="acc-btn acc-btn--ghost" (click)="ref.close()">Cancelar</button>
        <button type="submit" class="acc-btn acc-btn--primary" [disabled]="sending() || !valid()">{{ sending() ? 'Enviando…' : 'Enviar prueba' }}</button>
      </div>
    </form>
  `,
  styleUrl: '../launch-dialog/launch-dialog.component.scss',
})
export class TestEmailDialogComponent {
  private readonly api = inject(BulkEmailService);
  private readonly toast = inject(ToastService);
  private readonly data = inject<{ id: string }>(MAT_DIALOG_DATA);
  readonly ref = inject<MatDialogRef<TestEmailDialogComponent>>(MatDialogRef);
  readonly X = X;
  readonly email = signal<string>(inject(AuthService).user_info?.email ?? '');
  readonly sending = signal(false);
  readonly valid = computed(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email().trim()));

  constructor() {
    this.ref.addPanelClass('acc-modal-panel');
  }

  send(): void {
    if (this.sending() || !this.valid()) return;
    this.sending.set(true);
    this.api.sendTest(this.data.id, this.email().trim()).subscribe({
      next: ({ email }) => {
        this.toast.success(`Prueba enviada a ${email}`);
        this.ref.close();
      },
      error: (error) => {
        this.sending.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo enviar la prueba'));
      },
    });
  }
}
