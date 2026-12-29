import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { AuthService } from '../../../../core/services/auth.service';
import { FolioSettings, FolioSettingsService } from '../../services/folio-settings.service';

/** Un consecutivo para toda la empresa o uno por razón social. Solo se ve con dos o más razones sociales. */
@Component({
  selector: 'app-folio-scope-setting',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (settings(); as current) {
      @if (current.companies.length > 1) {
        <label class="fs">
          <input type="checkbox" [checked]="current.per_company" [disabled]="!canEdit || saving()" (change)="toggle($any($event.target))" />
          <span class="fs__copy">
            <b>Folios por razón social</b>
            <span>{{ hint() }}</span>
          </span>
        </label>
      }
    }
  `,
  styleUrl: './folio-scope-setting.component.scss',
})
export class FolioScopeSettingComponent {
  private readonly api = inject(FolioSettingsService);
  private readonly toast = inject(ToastService);

  readonly canEdit = inject(AuthService).hasPermission('FiscalConfiguration:Update');
  readonly settings = signal<FolioSettings | null>(null);
  readonly saving = signal(false);
  readonly hint = computed(() => {
    const current = this.settings();
    if (!current?.per_company) return 'Apagado: órdenes, compras, remisiones y facturas comparten un solo consecutivo.';
    return `Cada una lleva su propia cuenta: ${current.companies.map((company) => company.example).join(', ')}.`;
  });

  constructor() {
    this.api.get().subscribe({ next: (settings) => this.settings.set(settings), error: () => undefined });
  }

  toggle(input: HTMLInputElement): void {
    const wanted = input.checked;
    this.saving.set(true);
    this.api.update(wanted).subscribe({
      next: (settings) => {
        this.settings.set(settings);
        this.saving.set(false);
        this.toast.success(wanted ? 'Los siguientes folios van por razón social' : 'Los siguientes folios usan un solo consecutivo');
      },
      error: (error) => {
        input.checked = !wanted;
        this.saving.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo guardar'));
      },
    });
  }
}
