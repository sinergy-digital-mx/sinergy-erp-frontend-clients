import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { ImagePlus, LucideAngularModule, X } from 'lucide-angular';
import { firstValueFrom } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import type { UploadedImage } from '../../models/bulk-email.model';
import { BulkEmailService } from '../../services/bulk-email.service';
import { prepareImage } from '../../utils/image-file.util';

/** Foto de un bloque: subir, cambiar o quitar. */
@Component({
  selector: 'app-image-field',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (url(); as url) {
      <button type="button" class="photo" aria-label="Cambiar foto" [disabled]="busy()" (click)="file.click()"><img [src]="url" alt="" /></button>
      <button type="button" class="lp-btn" (click)="removed.emit()"><lucide-icon [img]="icons.X" [size]="14" />Quitar foto</button>
    } @else {
      <button type="button" class="empty" [disabled]="busy()" (click)="file.click()">
        <lucide-icon [img]="icons.ImagePlus" [size]="17" />{{ busy() ? 'Subiendo…' : 'Subir foto' }}
      </button>
    }
    <input #file type="file" accept="image/*" hidden (change)="choose($event)" />
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
    .photo { padding: 0; border: 0; border-radius: 8px; background: none; cursor: pointer; line-height: 0; }
    img { width: 92px; height: 62px; border-radius: 8px; object-fit: cover; }
    .empty { display: flex; align-items: center; justify-content: center; gap: 0.45rem; width: 100%; min-height: 52px; border: 1px dashed #b6c0d0; border-radius: 8px; background: #f8fafc; color: #334155; font: inherit; font-size: 0.84rem; font-weight: 500; cursor: pointer; }
    .empty:hover { border-color: #3b82f6; background: #eff6ff; }
    button:focus-visible { outline: 2px solid #3b82f6; outline-offset: 1px; }
  `,
})
export class ImageFieldComponent {
  private readonly api = inject(BulkEmailService);
  private readonly toast = inject(ToastService);
  readonly icons = { ImagePlus, X };
  readonly url = input<string | null | undefined>(null);
  readonly uploaded = output<UploadedImage>();
  readonly removed = output<void>();
  readonly busy = signal(false);

  async choose(event: Event): Promise<void> {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];
    field.value = '';
    if (!file) return;
    this.busy.set(true);
    try {
      const ready = await prepareImage(file);
      if (!ready) this.toast.warning('Esa imagen no se pudo usar. Prueba con una JPG o PNG.');
      else this.uploaded.emit(await firstValueFrom(this.api.uploadImage(ready)));
    } catch (error) {
      this.toast.error(resolveHttpErrorMessage(error, 'No se pudo subir la foto'));
    } finally {
      this.busy.set(false);
    }
  }
}
