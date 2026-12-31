import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { LucideAngularModule, TriangleAlert } from 'lucide-angular';
import { Observable } from 'rxjs';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { MAILER_SETTINGS_ROUTE, MAX_IMAGE_BYTES } from '../../config/bulk-email.config';
import { MARKETING_PERMISSIONS } from '../../config/permissions.config';
import type { EmailSettings, EmailSettingsInput } from '../../models/bulk-email.model';
import { BulkEmailService } from '../../services/bulk-email.service';

@Component({
  selector: 'app-email-settings',
  imports: [LucideAngularModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './email-settings.component.html',
  styleUrl: './email-settings.component.scss',
})
export class EmailSettingsComponent {
  private readonly api = inject(BulkEmailService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  readonly canEdit = inject(AuthService).hasPermission(MARKETING_PERMISSIONS.configure);

  readonly TriangleAlert = TriangleAlert;
  readonly mailerRoute = MAILER_SETTINGS_ROUTE;
  readonly settings = signal<EmailSettings | null>(null);
  readonly form = signal<EmailSettingsInput>({ company_name: '', address: '', color: '#1f2937', logo_id: null, daily_limit: 500 });
  readonly logoUrl = signal<string | null>(null);
  readonly busy = signal(false);
  readonly failed = signal(false);
  /** Pasos a mano: solo si la llave de Resend no puede dar de alta el aviso. */
  readonly manual = signal(false);
  readonly secret = signal('');

  readonly changed = computed(() => {
    const saved = this.settings();
    const form = this.form();
    return !!saved && (Object.keys(form) as Array<keyof EmailSettingsInput>).some((key) => form[key] !== saved[key]);
  });
  readonly valid = computed(() => {
    const form = this.form();
    return !!form.company_name.trim() && !!form.address.trim() && Number.isInteger(form.daily_limit) && form.daily_limit >= 1 && form.daily_limit <= 50_000;
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.failed.set(false);
    this.api.settings().subscribe({
      next: (settings) => this.apply(settings),
      error: (error) => {
        this.failed.set(true);
        this.showError(error, 'No se pudo cargar la configuración');
      },
    });
  }

  set<K extends keyof EmailSettingsInput>(field: K, value: EmailSettingsInput[K]): void {
    this.form.update((form) => ({ ...form, [field]: value }));
  }

  uploadLogo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) {
      this.toast.warning('El logo debe pesar menos de 2 MB');
      return;
    }
    this.run(this.api.uploadImage(file), 'No se pudo subir el logo', (image) => {
      this.set('logo_id', image.id);
      this.logoUrl.set(image.url);
    });
  }

  removeLogo(): void {
    this.set('logo_id', null);
    this.logoUrl.set(null);
  }

  save(): void {
    if (!this.valid()) return;
    this.run(this.api.saveSettings(this.form()), 'No se pudo guardar', (settings) => {
      this.apply(settings);
      this.toast.success('Configuración guardada');
    });
  }

  enableTracking(): void {
    const secret = this.manual() ? this.secret().trim() : undefined;
    if (this.manual() && !secret) return;
    this.run(
      this.api.enableTracking(secret),
      'No se pudo activar el seguimiento',
      (settings) => {
        this.track(settings);
        this.toast.success('Seguimiento activado');
      },
      () => this.manual.set(true),
    );
  }

  disableTracking(): void {
    this.dialog
      .open(AlertDialogComponent, {
        width: '420px',
        maxWidth: '92vw',
        data: {
          type: 'warning',
          title: 'Desactivar el seguimiento',
          message: 'Ya no sabrás quién recibió o abrió los correos, ni se quitarán solos los que no existen.',
          text_accept: 'Desactivar',
          text_cancel: 'Volver',
        },
      })
      .afterClosed()
      .subscribe((accepted) => accepted && this.run(this.api.disableTracking(), 'No se pudo desactivar', (settings) => this.track(settings)));
  }

  copyUrl(url: string): void {
    navigator.clipboard.writeText(url).then(
      () => this.toast.success('Liga copiada'),
      () => this.toast.warning('No se pudo copiar; selecciónala a mano'),
    );
  }

  private apply(settings: EmailSettings): void {
    this.settings.set(settings);
    const { company_name, address, color, logo_id, daily_limit } = settings;
    this.form.set({ company_name, address, color, logo_id, daily_limit });
    this.logoUrl.set(settings.logo_url);
  }

  /** Solo cambia el seguimiento: lo que se esté escribiendo en el formulario se conserva. */
  private track(settings: EmailSettings): void {
    this.settings.update((current) => (current ? { ...current, tracking: settings.tracking } : settings));
    this.manual.set(false);
    this.secret.set('');
  }

  private run<T>(request: Observable<T>, fallback: string, done: (result: T) => void, failed?: () => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: (result) => {
        this.busy.set(false);
        done(result);
      },
      error: (error) => {
        this.busy.set(false);
        failed?.();
        this.showError(error, fallback);
      },
    });
  }

  private showError(error: unknown, fallback: string): void {
    this.toast.error(resolveHttpErrorMessage(error, fallback));
  }
}
