import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CustomerProductLink, CustomerService } from '../../../../core/services/customer.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { ProductService } from '../../../settings/services/product.service';

/** Productos de interés del cliente: se guardan al agregar o quitar. */
@Component({
  selector: 'app-customer-products',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './customer-products.component.html',
  styleUrl: './customer-products.component.scss',
})
export class CustomerProductsComponent {
  readonly customerId = input.required<number>();
  readonly canEdit = input(false);

  private readonly customers = inject(CustomerService);
  private readonly catalog = inject(ProductService);
  private readonly toast = inject(ToastService);
  private readonly search$ = new Subject<string>();

  readonly products = signal<CustomerProductLink[]>([]);
  readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  readonly saving = signal(false);
  readonly term = signal('');
  readonly results = signal<{ id: string; name: string; sku: string }[]>([]);

  constructor() {
    effect(() => this.load(this.customerId()));
    this.search$
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((search) =>
          search.length < 2
            ? of(null)
            : this.catalog.getProducts({ search, limit: 20 }).pipe(catchError(() => of(null))),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((res) =>
        this.results.set(
          (res?.data ?? []).map((row) => ({ id: String(row.id), name: row.name ?? '', sku: row.sku ?? '' })),
        ),
      );
  }

  load(id: number): void {
    this.state.set('loading');
    this.customers.getCustomerProducts(id).subscribe({
      next: (rows) => {
        this.products.set(rows);
        this.state.set('ready');
      },
      error: () => this.state.set('error'),
    });
  }

  onSearch(value: string): void {
    this.term.set(value);
    this.search$.next(value.trim());
  }

  has(id: string): boolean {
    return this.products().some((row) => row.product_id === id);
  }

  add(id: string): void {
    if (!this.has(id)) this.save([...this.products().map((row) => row.product_id), id]);
  }

  remove(id: string): void {
    this.save(this.products().map((row) => row.product_id).filter((row) => row !== id));
  }

  private save(ids: string[]): void {
    if (!this.canEdit() || this.saving()) return;
    this.saving.set(true);
    this.customers.saveCustomerProducts(this.customerId(), ids).subscribe({
      next: (rows) => {
        this.products.set(rows);
        this.saving.set(false);
      },
      error: (error) => {
        this.saving.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudieron guardar los productos'));
      },
    });
  }
}
