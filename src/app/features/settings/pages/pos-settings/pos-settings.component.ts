import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/services/toast.service';
import { AuthService } from '../../../../core/services/auth.service';
import { PosSettings, PosSettingsService } from '../../../pos/services/pos-settings.service';

/** Quien entra a Configuración puede cambiarla (no hay permiso propio de configuración del POS). */
export const POS_SETTINGS_PERMISSIONS = {
  read: 'settings:ViewMenu',
  update: 'settings:ViewMenu',
} as const;

/** Configuración › Punto de venta: opciones del POS de la organización (pesar productos…). */
@Component({
  selector: 'app-pos-settings',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './pos-settings.component.html',
  styleUrl: './pos-settings.component.scss',
})
export class PosSettingsComponent implements OnInit {
  private readonly service = inject(PosSettingsService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly weighEnabled = computed(() => this.service.weighEnabled());
  readonly cancelNeedsApproval = computed(() => this.service.settings().cancel_needs_approval);
  readonly canEdit = signal(this.auth.hasPermission(POS_SETTINGS_PERMISSIONS.update));

  async ngOnInit(): Promise<void> {
    await this.service.load(true);
    this.loading.set(false);
  }

  toggleWeigh(enabled: boolean): Promise<void> {
    return this.save({ weigh_enabled: enabled }, enabled ? 'El punto de venta pedirá el peso' : 'El punto de venta ya no pide peso');
  }

  toggleCancelApproval(enabled: boolean): Promise<void> {
    return this.save(
      { cancel_needs_approval: enabled },
      enabled ? 'Solo un gerente podrá cancelar' : 'Las cancelaciones ya no piden autorización',
    );
  }

  private async save(patch: Partial<PosSettings>, message: string): Promise<void> {
    if (!this.canEdit() || this.saving()) return;
    this.saving.set(true);
    try {
      await this.service.update(patch);
      this.toast.success(message);
    } catch {
      this.toast.error('No se pudo guardar');
    } finally {
      this.saving.set(false);
    }
  }
}
