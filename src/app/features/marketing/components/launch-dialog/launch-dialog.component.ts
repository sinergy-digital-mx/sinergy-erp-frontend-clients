import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { LucideAngularModule, TriangleAlert, X } from 'lucide-angular';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { MAILER_SETTINGS_ROUTE } from '../../config/bulk-email.config';
import type { AudienceSummary, CampaignDetail, EmailSettings } from '../../models/bulk-email.model';
import { BulkEmailService } from '../../services/bulk-email.service';
import { count, leftOut, people } from '../../utils/bulk-email-format.util';

export interface LaunchDialogData {
  id: string;
  subject: string;
  summary: AudienceSummary;
  settings: EmailSettings;
}

const twoDigits = (value: number) => String(value).padStart(2, '0');
/** Valor de `datetime-local` en la hora de esta computadora. */
const localInput = (date: Date) =>
  `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}T${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;

/** Último paso: cuántos, cuándo y la confirmación de permiso. */
@Component({
  selector: 'app-launch-dialog',
  imports: [LucideAngularModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './launch-dialog.component.html',
  styleUrl: './launch-dialog.component.scss',
})
export class LaunchDialogComponent {
  private readonly api = inject(BulkEmailService);
  private readonly toast = inject(ToastService);
  readonly ref = inject<MatDialogRef<LaunchDialogComponent, CampaignDetail>>(MatDialogRef);
  readonly data = inject<LaunchDialogData>(MAT_DIALOG_DATA);

  readonly icons = { TriangleAlert, X };
  readonly mailerRoute = MAILER_SETTINGS_ROUTE;
  readonly people = people;
  readonly count = count;
  readonly summary = signal(this.data.summary);
  readonly later = signal(false);
  readonly when = signal(localInput(new Date(Date.now() + 60 * 60_000)));
  readonly min = localInput(new Date());
  readonly consent = signal(false);
  readonly saving = signal(false);

  readonly missing = computed(() => {
    if (!this.data.settings.sender) return 'sender';
    return this.data.settings.address.trim() ? '' : 'address';
  });
  readonly out = computed(() => leftOut(this.summary()));
  readonly days = computed(() => Math.ceil(this.summary().total / this.data.settings.daily_limit));
  readonly importedLeads = computed(() => this.summary().lead_origins.filter((item) => /import/i.test(item.origin)));
  readonly ready = computed(() => !this.missing() && this.consent() && (!this.later() || !!this.when()));

  constructor() {
    this.ref.addPanelClass('acc-modal-panel');
  }

  send(): void {
    if (this.saving() || !this.ready()) return;
    const when = this.later() ? new Date(this.when()) : null;
    if (when && when.getTime() < Date.now() + 60_000) {
      this.toast.warning('Elige una hora futura');
      return;
    }
    this.saving.set(true);
    this.api.launch(this.data.id, this.summary().total, when?.toISOString() ?? null).subscribe({
      next: (campaign) => {
        this.toast.success(when ? 'Campaña programada' : 'La campaña empezó a enviarse');
        this.ref.close(campaign);
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        // La lista cambió desde que se abrió la ventana: se muestra el número nuevo y se vuelve a confirmar.
        if (error.error?.summary) {
          this.summary.set(error.error.summary);
          this.consent.set(false);
        }
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo enviar'));
      },
    });
  }
}
