import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { concatMap, from, last } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { CompanySeries, DOCUMENT_KIND_LABELS, DocumentSeries, OrderDocumentKind } from '../../models/delivery-billing.model';
import { DeliveryBillingService } from '../../services/delivery-billing.service';

/** Siguiente folio de cada serie. Se usa al empezar, para continuar el consecutivo que ya llevaban. */
@Component({
  selector: 'app-document-series-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="so-modal">
      <div class="so-modal__header">
        <div class="so-modal__heading">
          <h2 class="so-modal__title">Folios</h2>
          <p class="so-modal__subtitle">
            {{ groups[0].id ? 'El siguiente número de cada serie, por razón social.' : 'El siguiente número de cada serie. Cada una lleva su propio consecutivo.' }}
          </p>
        </div>
        <button type="button" class="so-modal__close" aria-label="Cerrar" [disabled]="saving()" (click)="ref.close(null)">×</button>
      </div>
      <div class="so-modal__body">
        @for (group of groups; track group.id; let index = $index) {
          @if (group.name) { <h3 class="ds-company">{{ group.name }}</h3> }
          @for (kind of kinds; track kind) {
            <label class="ds-row">
              <b>{{ kind }}</b>
              <span>{{ labels[kind] }}</span>
              <input
                type="number"
                inputmode="numeric"
                min="1"
                step="1"
                [value]="values()[index][kind]"
                (input)="set(index, kind, $any($event.target).value)"
              />
            </label>
          }
        }
        @if (error()) { <p class="ds-error" role="alert">{{ error() }}</p> }
      </div>
      <div class="so-modal__footer">
        <button type="button" class="so-modal__btn so-modal__btn--ghost" [disabled]="saving()" (click)="ref.close(null)">Cancelar</button>
        <button type="button" class="so-modal__btn so-modal__btn--primary" [disabled]="saving()" (click)="save()">{{ saving() ? 'Guardando…' : 'Guardar' }}</button>
      </div>
    </div>
  `,
  styleUrl: './document-series-dialog.component.scss',
})
export class DocumentSeriesDialogComponent {
  private readonly current = inject<DocumentSeries>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<DocumentSeriesDialogComponent, DocumentSeries | null>);
  private readonly api = inject(DeliveryBillingService);
  private readonly toast = inject(ToastService);

  readonly kinds: OrderDocumentKind[] = ['RE', 'CN', 'CR', 'N'];
  readonly labels = DOCUMENT_KIND_LABELS;
  /** Uno por razón social, o uno solo sin nombre si el consecutivo es de toda la empresa. */
  readonly groups: CompanySeries[] = this.current.companies?.length ? this.current.companies : [{ ...this.current, id: '', name: '' }];
  readonly values = signal<CompanySeries[]>(this.groups.map((group) => ({ ...group })));
  readonly saving = signal(false);
  readonly error = signal('');

  set(index: number, kind: OrderDocumentKind, value: string): void {
    this.values.update((values) => values.map((group, at) => (at === index ? { ...group, [kind]: Number(value) } : group)));
  }

  save(): void {
    const changed = this.values().flatMap((group, index) =>
      this.kinds.filter((kind) => group[kind] !== this.groups[index][kind]).map((kind) => ({ kind, next: group[kind], company: group.id || undefined })),
    );
    if (!changed.length) return this.ref.close(null);
    if (changed.some(({ next }) => !Number.isInteger(next) || next < 1)) {
      return this.error.set('Cada folio debe ser un número entero mayor a cero.');
    }
    this.error.set('');
    this.saving.set(true);
    from(changed)
      .pipe(
        concatMap(({ kind, next, company }) => this.api.setSeries(kind, next, company)),
        last(),
      )
      .subscribe({
        next: (series) => {
          this.toast.success('Folios guardados');
          this.ref.close(series);
        },
        error: (error) => {
          this.saving.set(false);
          this.error.set(resolveHttpErrorMessage(error, 'No se pudieron guardar los folios'));
        },
      });
  }
}
