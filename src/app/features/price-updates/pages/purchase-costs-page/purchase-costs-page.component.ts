import { ChangeDetectionStrategy, Component, HostListener, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { AgentChatComponent } from '../../../../core/components/agent-chat/agent-chat.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { priceAgentConfig } from '../../config/agent.config';
import type { AgentChatConfig } from '../../../../core/components/agent-chat/agent-chat.model';
import { PRICE_UPDATE_PERMISSIONS } from '../../config/permissions.config';
import { PurchaseCostFilter, PurchaseCostLog, PurchaseCostRow, PurchaseCostSheet } from '../../models/purchase-cost.model';
import { PurchaseCostService } from '../../services/purchase-cost.service';
import { editorValue, formatMoney, localShortDate, parseAmount } from '../../utils/price-update-calc';

type Field = 'cost' | 'note';

interface CostView extends PurchaseCostRow {
  /** "Caja", "Docena de 12 mazo". */
  presentation: string;
  /** "Kilo ÷ 9.4": lo que sale de este costo. */
  linked: string;
  delta: { text: string; tone: 'up' | 'down' } | null;
  updated: string;
}

/**
 * Costos de compra: una sola lista viva con el último costo de cada producto. No mueve precios:
 * el borrador avisa del cambio y ahí se decide traerlo. Cada celda guarda al salir o con Enter.
 */
@Component({
  selector: 'app-purchase-costs-page',
  standalone: true,
  imports: [RouterLink, AgentChatComponent, PageHeaderComponent, StatStripComponent],
  templateUrl: './purchase-costs-page.component.html',
  styleUrl: './purchase-costs-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseCostsPageComponent implements OnInit, OnDestroy {
  readonly rows = signal<CostView[]>([]);
  readonly sheet = signal<PurchaseCostSheet | null>(null);
  readonly loading = signal(true);
  readonly search = signal('');
  readonly filter = signal<PurchaseCostFilter>('all');
  readonly page = signal(1);
  readonly limit = signal(40);
  readonly pageSizes = [20, 40, 80, 100];
  readonly saving = signal<ReadonlySet<string>>(new Set());
  readonly saved = signal<ReadonlySet<string>>(new Set());
  /** Celda con un valor que no se pudo guardar. */
  readonly invalid = signal<{ id: string; message: string } | null>(null);
  readonly history = signal<{ row: CostView; logs: PurchaseCostLog[] | null } | null>(null);
  readonly agent: AgentChatConfig;
  readonly canSeePrices: boolean;

  readonly total = computed(() => this.sheet()?.meta.total ?? 0);
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));
  readonly rangeStart = computed(() => (this.total() ? (this.page() - 1) * this.limit() + 1 : 0));
  readonly rangeEnd = computed(() => Math.min(this.page() * this.limit(), this.total()));
  readonly stats = computed<StatStripItem[]>(() => {
    const stats = this.sheet()?.stats;
    if (!stats) return [];
    return [
      { key: 'all', label: 'Productos', count: stats.products, meta: 'Los que se compran' },
      { key: 'recent', label: 'Últimas 24 horas', count: stats.recent, meta: 'Capturados' },
      { key: 'up', label: 'Al alza', count: stats.up, meta: 'Contra el costo anterior', tone: stats.up ? 'late' : 'default' },
      { key: 'down', label: 'A la baja', count: stats.down, meta: 'Contra el costo anterior', tone: stats.down ? 'good' : 'default' },
      { key: 'missing', label: 'Sin costo', count: stats.missing, meta: 'Falta capturar' },
    ];
  });

  private searchTimer?: ReturnType<typeof setTimeout>;
  private request = 0;
  private alive = true;

  constructor(
    private readonly api: PurchaseCostService,
    private readonly toast: ToastService,
    auth: AuthService,
  ) {
    this.agent = priceAgentConfig(auth);
    this.canSeePrices =
      auth.hasPermission(PRICE_UPDATE_PERMISSIONS.read) || auth.hasPermission(PRICE_UPDATE_PERMISSIONS.viewMenu);
  }

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.alive = false;
    clearTimeout(this.searchTimer);
  }

  money(value: number | null): string {
    return formatMoney(value);
  }

  inputValue(value: number | null): string {
    return editorValue(value);
  }

  readonly change = costDelta;

  date(value: string): string {
    return localShortDate(value);
  }

  applyFilter(key: string | null): void {
    const next = (key ?? 'all') as PurchaseCostFilter;
    this.filter.set(this.filter() === next ? 'all' : next);
    this.goTo(1);
  }

  onSearch(value: string): void {
    this.search.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.goTo(1), 280);
  }

  clearFilters(): void {
    this.search.set('');
    this.filter.set('all');
    this.goTo(1);
  }

  setLimit(value: string): void {
    this.limit.set(Number(value));
    this.goTo(1);
  }

  goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  /** Enter guarda y baja al siguiente producto, como en Excel; Esc regresa el valor. */
  onKey(event: KeyboardEvent, row: CostView, field: Field): void {
    const input = event.target as HTMLInputElement;
    if (event.key === 'Escape') {
      input.value = field === 'cost' ? editorValue(row.cost) : (row.note ?? '');
      this.invalid.set(null);
      input.blur();
      return;
    }
    const step = event.key === 'ArrowUp' ? -1 : event.key === 'Enter' || event.key === 'ArrowDown' ? 1 : 0;
    if (!step) return;
    event.preventDefault();
    const cells = Array.from(document.querySelectorAll<HTMLInputElement>(`[data-cost-cell="${field}"]`)).filter(
      (item) => item.offsetParent !== null,
    );
    const next = cells[cells.indexOf(input) + step];
    if (next) {
      next.focus();
      next.select();
    } else input.blur();
  }

  saveCost(row: CostView, raw: string): void {
    if (this.invalid()?.id === row.id) this.invalid.set(null);
    const text = raw.trim();
    // "250/290" es un rango, no una división: aquí se pide un solo costo.
    const cost = text.includes('/') ? 'invalid' : parseAmount(text);
    if (cost === row.cost) return;
    if (cost === 'invalid' || !cost) {
      const message = text.includes('/')
        ? 'Escribe un solo costo; el rango va en la nota'
        : 'Escribe un costo mayor a cero';
      this.invalid.set({ id: row.id, message });
      return;
    }
    this.save(row, { cost });
  }

  saveNote(row: CostView, raw: string): void {
    const note = raw.trim() || null;
    if (note === (row.note ?? null)) return;
    if (row.cost == null) {
      this.invalid.set({ id: row.id, message: 'Primero escribe el costo' });
      return;
    }
    this.save(row, { cost: row.cost, note });
  }

  openHistory(row: CostView): void {
    this.history.set({ row, logs: null });
    this.api.history(row.id).subscribe({
      next: (logs) => {
        if (this.history()?.row.id === row.id) this.history.set({ row, logs });
      },
      error: () => {
        this.history.set(null);
        this.toast.show('No se pudo cargar el historial', 'error');
      },
    });
  }

  @HostListener('document:keydown.escape')
  closeHistory(): void {
    this.history.set(null);
  }

  private save(row: CostView, body: { cost: number; note?: string | null }): void {
    this.mark(this.saving, row.id, true);
    this.mark(this.saved, row.id, false);
    this.api.save(row.id, body).subscribe({
      next: (next) => {
        if (!this.alive) return;
        this.mark(this.saving, row.id, false);
        this.mark(this.saved, row.id, true);
        this.rows.update((rows) => rows.map((item) => (item.id === row.id ? toCostView(next) : item)));
        this.refreshStats();
      },
      error: (err) => {
        if (!this.alive) return;
        this.mark(this.saving, row.id, false);
        this.invalid.set({ id: row.id, message: 'No se guardó. Inténtalo de nuevo' });
        const message = err?.error?.message;
        this.toast.show(typeof message === 'string' ? message : 'No se pudo guardar el costo', 'error');
      },
    });
  }

  load(): void {
    const request = ++this.request;
    this.loading.set(true);
    this.api
      .list({ page: this.page(), limit: this.limit(), search: this.search(), filter: this.filter() })
      .subscribe({
        next: (sheet) => {
          if (!this.alive || request !== this.request) return;
          this.sheet.set(sheet);
          this.rows.set(sheet.data.map(toCostView));
          this.saved.set(new Set());
          this.invalid.set(null);
          this.loading.set(false);
        },
        error: () => {
          if (!this.alive || request !== this.request) return;
          this.loading.set(false);
          this.toast.show('No se pudieron cargar los costos', 'error');
        },
      });
  }

  /** Conteos nuevos sin mover los renglones que se están capturando. */
  private refreshStats(): void {
    this.api.list({ page: 1, limit: 1, search: '', filter: 'all' }).subscribe({
      next: ({ stats }) => {
        if (this.alive) this.sheet.update((sheet) => (sheet ? { ...sheet, stats } : sheet));
      },
    });
  }

  private mark(target: typeof this.saving, id: string, on: boolean): void {
    target.update((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }
}

function costDelta(cost: number | null, previous: number | null): CostView['delta'] {
  const change = cost != null && previous ? (cost / previous - 1) * 100 : 0;
  if (Math.abs(change) < 0.05) return null;
  return { text: `${change > 0 ? '+' : ''}${change.toFixed(1)}%`, tone: change > 0 ? 'up' : 'down' };
}

function toCostView(row: PurchaseCostRow): CostView {
  const unit = row.unit.toLowerCase();
  const name = row.cost_unit || row.unit;
  const linked = row.dependents
    .filter((item) => item.operation !== 'add')
    .map((item) => `${item.unit} ${item.operation === 'divide' ? '÷' : '×'} ${item.value}`)
    .join(' · ');
  return {
    ...row,
    presentation:
      name.charAt(0).toUpperCase() + name.slice(1) + (row.cost_divisor !== 1 && !linked ? ` de ${row.cost_divisor} ${unit}` : ''),
    linked,
    delta: costDelta(row.cost, row.previous_cost),
    updated: localShortDate(row.updated_at),
  };
}
