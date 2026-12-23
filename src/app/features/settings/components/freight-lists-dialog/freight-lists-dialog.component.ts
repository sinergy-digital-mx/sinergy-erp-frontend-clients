import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { Observable, Subject, catchError, concat, debounceTime, finalize, last, of, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { FreightList, FreightListProduct, FreightTier } from '../../models/freight-list.model';
import { FreightListService } from '../../services/freight-list.service';
import { ProductService } from '../../services/product.service';

/** Renglón del formulario: texto hasta validar. */
interface TierDraft {
  pieces: string;
  price: string;
}

const SEARCH_LIMIT = 100;

/** Submódulo Flete: listas de flete por número de piezas y los productos que las usan. */
@Component({
  selector: 'app-freight-lists-dialog',
  standalone: true,
  imports: [CurrencyPipe],
  templateUrl: './freight-lists-dialog.component.html',
  styleUrls: ['./freight-lists-dialog.component.scss'],
})
export class FreightListsDialogComponent implements OnInit {
  private readonly service = inject(FreightListService);
  private readonly productService = inject(ProductService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly dialogRef = inject(MatDialogRef<FreightListsDialogComponent>);

  readonly canCreate = this.auth.hasPermission('products:Create');
  readonly canUpdate = this.auth.hasPermission('products:Update');
  readonly canDelete = this.auth.hasPermission('products:Delete');

  readonly lists = signal<FreightList[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly confirmingId = signal<string | null>(null);

  /** null = se ve la lista; id vacío = lista nueva. */
  readonly editingId = signal<string | null>(null);
  readonly name = signal('');
  readonly active = signal(true);
  readonly tiers = signal<TierDraft[]>([]);
  readonly products = signal<FreightListProduct[]>([]);

  readonly search = signal('');
  readonly searching = signal(false);
  private readonly found = signal<FreightListProduct[]>([]);
  private readonly search$ = new Subject<string>();
  readonly results = computed(() => {
    const chosen = new Set(this.products().map((product) => product.id));
    return this.found().filter((product) => !chosen.has(product.id));
  });

  constructor() {
    this.dialogRef.addPanelClass(['catalog-modal-panel', 'catalog-modal-panel--wide']);
    this.search$
      .pipe(
        debounceTime(300),
        switchMap((term) => {
          if (term.length < 2) return of(null);
          this.searching.set(true);
          return this.productService
            .getProducts({ search: term, limit: SEARCH_LIMIT, page: 1, item_kind: 'goods', is_active: true })
            .pipe(catchError(() => {
              this.toast.show('No se pudieron buscar los productos', 'error');
              return of(null);
            }));
        }),
        takeUntilDestroyed(),
      )
      .subscribe((response) => {
        this.searching.set(false);
        this.found.set((response?.data ?? []).map(({ id, sku, name }) => ({ id, sku, name })));
      });
  }

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.service.findAll().pipe(finalize(() => this.loading.set(false))).subscribe({
      next: (lists) => this.lists.set(lists),
      error: (error) => this.fail(error, 'No se pudieron cargar las listas de flete'),
    });
  }

  open(list?: FreightList): void {
    this.confirmingId.set(null);
    this.editingId.set(list?.id ?? '');
    this.name.set(list?.name ?? '');
    this.active.set(list?.is_active ?? true);
    this.tiers.set(
      list?.tiers.map((tier) => ({ pieces: String(tier.pieces), price: String(tier.price) })) ?? [{ pieces: '1', price: '' }],
    );
    this.products.set([...(list?.products ?? [])]);
    this.onSearch('');
  }

  addTier(): void {
    this.tiers.update((rows) => [
      ...rows,
      { pieces: String(Math.max(0, ...rows.map((row) => Number(row.pieces) || 0)) + 1), price: '' },
    ]);
  }

  setTier(index: number, field: keyof TierDraft, value: string): void {
    this.tiers.update((rows) => rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }

  removeTier(index: number): void {
    this.tiers.update((rows) => rows.filter((_, i) => i !== index));
  }

  onSearch(value: string): void {
    this.search.set(value);
    this.found.set([]);
    this.search$.next(value.trim());
  }

  addProducts(products: FreightListProduct[]): void {
    this.products.update((current) => [...current, ...products]);
  }

  removeProduct(id: string): void {
    this.products.update((current) => current.filter((product) => product.id !== id));
  }

  save(): void {
    if (this.saving()) return;
    const id = this.editingId() || null;
    const name = this.name().trim();
    const tiers: FreightTier[] = this.tiers().map((row) => ({
      pieces: Number(row.pieces),
      price: Number(row.price.replace(/[$,\s]/g, '')),
    }));
    if (!name) return this.warn('Escribe el nombre de la lista');
    if (!tiers.length || tiers.some((t) => !Number.isInteger(t.pieces) || t.pieces < 1 || !(t.price > 0))) {
      return this.warn('Cada renglón necesita piezas y un precio mayor a 0');
    }

    const before = this.lists().find((list) => list.id === id)?.products.map((product) => product.id) ?? [];
    const now = this.products().map((product) => product.id);
    const added = now.filter((productId) => !before.includes(productId));
    const removed = before.filter((productId) => !now.includes(productId));

    this.saving.set(true);
    this.service.save(id, { name, tiers, is_active: this.active() }).pipe(
      switchMap((list) => {
        // Si falla la asignación, al reintentar se edita la lista ya creada.
        this.editingId.set(list.id);
        const steps: Observable<unknown>[] = [of(null)];
        for (let i = 0; i < added.length; i += 500) steps.push(this.service.assign(added.slice(i, i + 500), list.id));
        for (let i = 0; i < removed.length; i += 500) steps.push(this.service.assign(removed.slice(i, i + 500), null));
        return concat(...steps).pipe(last());
      }),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        this.toast.show('Lista de flete guardada', 'success');
        this.editingId.set(null);
        this.load();
      },
      error: (error) => this.fail(error, 'No se pudo guardar la lista'),
    });
  }

  remove(list: FreightList): void {
    this.saving.set(true);
    this.service.remove(list.id).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.confirmingId.set(null);
        this.toast.show('Lista de flete eliminada', 'success');
        this.load();
      },
      error: (error) => this.fail(error, 'No se pudo eliminar la lista'),
    });
  }

  close(): void {
    this.dialogRef.close();
  }

  private warn(message: string): void {
    this.toast.show(message, 'error');
  }

  private fail(error: { error?: { message?: string | string[] } }, fallback: string): void {
    const message = error?.error?.message;
    this.warn((Array.isArray(message) ? message[0] : message) || fallback);
  }
}
