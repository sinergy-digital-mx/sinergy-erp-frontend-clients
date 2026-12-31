import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, signal, Signal } from '@angular/core';

export interface PageChange {
  page: number;
  limit: number;
}

/** Paginador único de las listas: «1–50 de 324», cuántas por página y las flechas. Sirve en tabla y en tarjetas. */
@Component({
  selector: 'app-list-pager',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (total()) {
      <span class="range"><strong>{{ from() }}–{{ to() }}</strong> de {{ total().toLocaleString('es-MX') }}</span>
      @if (total() > options()[0]) {
        <label class="size">
          <span>Por página</span>
          <select aria-label="Cuántas por página" [disabled]="busy()" (change)="resize($any($event.target).value)">
            @for (option of options(); track option) {
              <option [value]="option" [selected]="option === limit()">{{ option }}</option>
            }
          </select>
        </label>
        <div class="nav" role="group" aria-label="Páginas">
          <button type="button" aria-label="Página anterior" [disabled]="busy() || page() <= 1" (click)="go(page() - 1)">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          <span><strong>{{ page() }}</strong> / {{ pages() }}</span>
          <button type="button" aria-label="Página siguiente" [disabled]="busy() || page() >= pages()" (click)="go(page() + 1)">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
          </button>
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex: none;
      align-items: center;
      gap: 0.9rem;
      min-height: 44px;
      margin-top: 0.5rem;
      padding: 0 0.75rem;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      background: #fff;
      color: #64748b;
      font-size: 0.8rem;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    :host(.is-empty) {
      display: none;
    }

    strong {
      color: #0f172a;
      font-weight: 600;
    }

    .range {
      margin-right: auto;
    }

    .size {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      margin: 0;
    }

    .size select:not(#x-none) {
      width: auto;
      min-width: 64px;
      height: 30px;
      min-height: 30px;
      padding: 0 1.5rem 0 0.55rem;
      border: 1px solid #e5e7eb;
      border-radius: 7px;
      background-color: #fff;
      color: #0f172a;
      font: inherit;
      font-weight: 600;
    }

    .nav {
      display: inline-flex;
      align-items: center;
      overflow: hidden;
      border: 1px solid #e5e7eb;
      border-radius: 7px;
    }

    .nav span {
      min-width: 58px;
      padding: 0 0.5rem;
      text-align: center;
    }

    .nav button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 28px;
      padding: 0;
      border: 0;
      background: transparent;
      color: #0f172a;
      cursor: pointer;
    }

    .nav button:hover:not(:disabled) {
      background: #f1f5f9;
    }

    .nav button:disabled {
      color: #cbd5e1;
      cursor: default;
    }

    /* Con tabla: es el pie de la misma caja. La tabla pierde su borde de abajo en _list-page.scss. */
    @media (min-width: 1280px) {
      :host {
        margin-top: 0;
        border-top-color: #eef0f3;
        border-radius: 0 0 10px 10px;
        color: #94a3b8;
        font-size: 12px;
      }

      .range strong {
        color: #475569;
      }
    }

    @media (max-width: 1023px) {
      :host {
        min-height: 52px;
      }

      .size select:not(#x-none) {
        height: 36px;
        min-height: 36px;
      }

      .nav button {
        width: 40px;
        height: 36px;
      }
    }

    @media (max-width: 560px) {
      :host {
        gap: 0.5rem;
        padding: 0 0.6rem;
      }

      .size > span {
        display: none;
      }

      .nav span {
        min-width: 48px;
        padding: 0 0.25rem;
      }

      .nav button {
        width: 36px;
      }
    }
  `,
  host: { '[class.is-empty]': '!total()' },
})
export class ListPagerComponent {
  readonly page = input.required<number>();
  readonly limit = input.required<number>();
  readonly total = input.required<number>();
  readonly limits = input<readonly number[]>([25, 50, 100]);
  readonly busy = input(false);
  readonly pageChange = output<PageChange>();

  readonly options = computed(() => [...new Set([...this.limits(), this.limit()])].sort((a, b) => a - b));
  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));
  readonly from = computed(() => ((this.page() - 1) * this.limit() + 1).toLocaleString('es-MX'));
  readonly to = computed(() => Math.min(this.page() * this.limit(), this.total()).toLocaleString('es-MX'));

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  go(page: number): void {
    this.toTop();
    this.pageChange.emit({ page, limit: this.limit() });
  }

  resize(value: string): void {
    this.toTop();
    this.pageChange.emit({ page: 1, limit: Number(value) });
  }

  /** La página nueva empieza desde arriba: la tabla con su propio scroll o las tarjetas de la pantalla. */
  private toTop(): void {
    const siblings = [...(this.host.nativeElement.parentElement?.children ?? [])] as HTMLElement[];
    const list = siblings.slice(0, siblings.indexOf(this.host.nativeElement)).reverse().find((item) => item.offsetHeight > 0);
    if (!list) return;
    list.scrollTop = 0;
    if (list.getBoundingClientRect().top < 0) {
      list.style.scrollMarginTop = '64px';
      list.scrollIntoView({ block: 'start' });
    }
  }
}

/** Páginas de una lista que ya llegó completa. Al filtrar, una página que ya no existe se queda en la última. */
export class LocalPager<T> {
  readonly limit = signal(50);
  private readonly wanted = signal(1);
  readonly total = computed(() => this.source().length);
  readonly page = computed(() => Math.min(this.wanted(), Math.max(1, Math.ceil(this.total() / this.limit()))));
  readonly rows = computed(() => this.source().slice((this.page() - 1) * this.limit(), this.page() * this.limit()));

  constructor(private readonly source: Signal<readonly T[]>) {}

  go(change: PageChange): void {
    this.limit.set(change.limit);
    this.wanted.set(change.page);
  }

  first(): void {
    this.wanted.set(1);
  }
}
