import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/services/toast.service';
import { VersionDetail, VersionList } from '../../models/price-list-version.model';
import { PriceListVersionService } from '../../services/price-list-version.service';
import { saveBlob } from '../../utils/version-status';

/** Pestaña "Archivos": PDF y Excel con los precios de esta versión. El envío vive en Envío de listas. */
@Component({
  selector: 'app-version-files-panel',
  imports: [RouterLink],
  templateUrl: './version-files-panel.component.html',
  styleUrl: './version-files-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VersionFilesPanelComponent {
  private readonly api = inject(PriceListVersionService);
  private readonly toast = inject(ToastService);

  readonly detail = input.required<VersionDetail>();
  readonly isDraft = computed(() => this.detail().version.status === 'draft');
  readonly downloading = signal<string | null>(null);

  download(list: VersionList, format: 'pdf' | 'xlsx'): void {
    if (this.downloading()) return;
    this.downloading.set(`${list.id}:${format}`);
    this.api.export(this.detail().version.id, list.id, format).subscribe({
      next: (response) => {
        this.downloading.set(null);
        if (response.body) saveBlob(response.body, response.headers.get('Content-Disposition'), `lista-${list.label}.${format}`);
      },
      error: () => {
        this.downloading.set(null);
        this.toast.show('No se pudo generar el archivo', 'error');
      },
    });
  }
}
