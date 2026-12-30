import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, debounceTime, of, switchMap, tap } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { VersionProductOption, VersionRow } from '../../models/price-list-version.model';
import { PriceListVersionService } from '../../services/price-list-version.service';

/** Agrega al borrador un producto que todavía no tiene precio en sus listas. */
@Component({
  selector: 'app-add-product-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './add-product-dialog.component.scss',
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="pu-overlay" (click)="closed.emit()">
      <div class="pu-dialog" role="dialog" aria-modal="true" aria-labelledby="ap-title" (click)="$event.stopPropagation()">
        <header class="pu-dialog__head">
          <div>
            <h3 id="ap-title">Agregar producto</h3>
            <p>Para productos que aún no tienen precio en estas listas. Después le pones su precio en la hoja.</p>
          </div>
          <button type="button" class="pu-dialog__close" (click)="closed.emit()" aria-label="Cerrar">×</button>
        </header>
        <div class="pu-dialog__body">
          <label class="pu-field">
            <span>Producto</span>
            <input #box type="search" placeholder="Nombre o código" [value]="search()" (input)="onSearch($any($event.target).value)" />
          </label>
          <ul class="ap-options" [attr.aria-busy]="loading()">
            @for (option of options(); track option.id) {
              <li>
                <button type="button" [disabled]="!!adding()" (click)="add(option)">
                  <span><b>{{ option.name }}</b><small>{{ option.code }}</small></span>
                  <em>{{ adding() === option.id ? 'Agregando…' : 'Agregar' }}</em>
                </button>
              </li>
            } @empty {
              <li class="ap-empty">
                @if (search().trim().length < 2) {
                  Escribe al menos 2 letras.
                } @else if (loading()) {
                  Buscando…
                } @else {
                  Sin resultados. Si el producto ya está en el borrador, búscalo en la hoja.
                }
              </li>
            }
          </ul>
        </div>
      </div>
    </div>
  `,
})
export class AddProductDialogComponent {
  private readonly api = inject(PriceListVersionService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');

  readonly versionId = input.required<string>();
  readonly closed = output<void>();
  readonly added = output<VersionRow>();

  readonly search = signal('');
  readonly loading = signal(false);
  readonly options = signal<VersionProductOption[]>([]);
  readonly adding = signal<string | null>(null);
  private readonly terms = new Subject<string>();

  constructor() {
    afterNextRender(() => this.box()?.nativeElement.focus());
    this.terms
      .pipe(
        tap((term) => this.loading.set(term.length >= 2)),
        debounceTime(280),
        switchMap((term) =>
          term.length < 2
            ? of([])
            : this.api.productOptions(this.versionId(), term).pipe(
                catchError(() => {
                  this.toast.show('No se pudo buscar', 'error');
                  return of([]);
                }),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((options) => {
        this.options.set(options);
        this.loading.set(false);
      });
  }

  onSearch(value: string): void {
    this.search.set(value);
    this.terms.next(value.trim());
  }

  add(option: VersionProductOption): void {
    if (this.adding()) return;
    this.adding.set(option.id);
    this.api
      .addProduct(this.versionId(), option.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (row) => this.added.emit(row),
        error: (err) => {
          this.adding.set(null);
          this.toast.show(err?.error?.message || 'No se pudo agregar el producto', 'error');
        },
      });
  }
}
