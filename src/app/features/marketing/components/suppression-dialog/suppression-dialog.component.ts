import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { BulkEmailService } from '../../services/bulk-email.service';
import { count, parseExtra } from '../../utils/bulk-email-format.util';

@Component({
  selector: 'app-suppression-dialog',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="acc-modal">
      <div class="acc-modal__head">
        <div class="acc-modal__heading"><h2 class="acc-modal__title">Agregar a la lista de bajas</h2></div>
        <button type="button" class="acc-modal__close" aria-label="Cerrar" (click)="ref.close(false)"><lucide-icon [img]="X" [size]="18" /></button>
      </div>
      <div class="acc-modal__body">
        <label class="field">
          <span>Correos, uno por renglón</span>
          <textarea rows="7" placeholder="ana@correo.com" [value]="text()" (input)="text.set($any($event.target).value)"></textarea>
          <small>Ya no recibirán ninguna campaña. Los recibos y facturas les siguen llegando.</small>
        </label>
      </div>
      <div class="acc-modal__foot">
        <button type="button" class="acc-btn acc-btn--ghost" (click)="ref.close(false)">Cancelar</button>
        <button type="button" class="acc-btn acc-btn--primary" [disabled]="saving() || !emails().length || emails().length > 1000" (click)="save()">{{ label() }}</button>
      </div>
    </div>
  `,
  styleUrl: '../launch-dialog/launch-dialog.component.scss',
})
export class SuppressionDialogComponent {
  private readonly api = inject(BulkEmailService);
  private readonly toast = inject(ToastService);
  readonly ref = inject<MatDialogRef<SuppressionDialogComponent, boolean>>(MatDialogRef);
  readonly X = X;
  readonly text = signal('');
  readonly saving = signal(false);
  readonly emails = computed(() => parseExtra(this.text()).list.map((item) => item.email));
  readonly label = computed(() => {
    const total = this.emails().length;
    if (this.saving()) return 'Guardando…';
    if (total > 1000) return 'Máximo 1,000 a la vez';
    return total ? `Agregar ${count(total)}` : 'Agregar';
  });

  constructor() {
    this.ref.addPanelClass('acc-modal-panel');
  }

  save(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.api.addSuppressions(this.emails()).subscribe({
      next: () => {
        this.toast.success('Lista de bajas actualizada');
        this.ref.close(true);
      },
      error: (error) => {
        this.saving.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudieron agregar'));
      },
    });
  }
}
