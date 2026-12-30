import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnDestroy,
  OnInit,
  afterNextRender,
  computed,
  signal,
  HostListener,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
import { ProductDetailModalComponent } from '../../../settings/components/product-detail-modal/product-detail-modal.component';
import { PRODUCT_DETAIL_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
} from '../../../../core/components/list-page';
import { AgentChatComponent } from '../../../../core/components/agent-chat/agent-chat.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ListAddEvent, ListSaveEvent } from '../../components/list-picker/list-picker.component';
import { ToastService } from '../../../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../components/confirm-dialog/confirm-dialog.component';
import { ListPickerComponent } from '../../components/list-picker/list-picker.component';
import {
  EditorAnchor,
  EditorFocus,
  ProductPriceEditorComponent,
} from '../../components/product-price-editor/product-price-editor.component';
import { PublishDialogComponent } from '../../components/publish-dialog/publish-dialog.component';
import { AddProductDialogComponent } from '../../components/add-product-dialog/add-product-dialog.component';
import { VersionFilesPanelComponent } from '../../components/version-files-panel/version-files-panel.component';
import { priceAgentConfig } from '../../config/agent.config';
import type { AgentChatConfig } from '../../../../core/components/agent-chat/agent-chat.model';
import { PRICE_UPDATE_PERMISSIONS } from '../../config/permissions.config';
import { ProductPriceChanges, SheetFilter, VersionDetail, VersionList, VersionRow } from '../../models/price-list-version.model';
import { PriceListVersionService } from '../../services/price-list-version.service';
import {
  ViewRow,
  ViewSlot,
  applyMarginPrices,
  editorValue,
  parseAmount,
  refreshView,
  rowAutomaticBase,
  toView,
  stampText,
  validityText,
} from '../../utils/price-update-calc';
import { VERSION_STATUS } from '../../utils/version-status';

type Tab = 'prices' | 'files';
type Confirm = 'discard' | 'margins' | null;

/** Última compra en edición dentro de la celda. */
interface EditState {
  productId: string;
  initial: string;
}

const VISIBLE_KEY = 'pu.visibleLists';

/** Cada cuánto se revisa si Compras cambió algún costo. */
const POLL_MS = 60_000;

const FILTER_LABELS: Record<SheetFilter, string> = {
  all: 'Todos',
  cost_changed: 'Costo base cambió',
  cost_up: 'Al alza',
  cost_down: 'A la baja',
  price_changed: 'Precio cambió',
  no_purchase: 'Sin costo',
  no_price: 'Sin precio',
  cost_pending: 'Con costo nuevo',
};

/** Hoja de una versión: borrador editable o publicada de solo lectura, y pestaña de archivos. */
@Component({
  selector: 'app-price-list-version-page',
  standalone: true,
  imports: [
    ProductPriceEditorComponent,
    AgentChatComponent,
    PageHeaderComponent,
    FilterChipsComponent,
    ListPickerComponent,
    PublishDialogComponent,
    ConfirmDialogComponent,
    VersionFilesPanelComponent,
    AddProductDialogComponent,
    RouterLink,
  ],
  templateUrl: './price-list-version-page.component.html',
  styleUrl: './price-list-version-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PriceListVersionPageComponent implements OnInit, OnDestroy {
  readonly detail = signal<VersionDetail | null>(null);
  readonly rows = signal<ViewRow[]>([]);
  readonly loading = signal(true);
  readonly sheetLoading = signal(false);
  readonly page = signal(1);
  readonly total = signal(0);
  readonly search = signal('');
  readonly filter = signal<SheetFilter>('all');
  readonly tab = signal<Tab>('prices');
  readonly editing = signal<EditState | null>(null);
  /** Ventana de edición: producto abierto y campo que recibe el foco. */
  readonly productEdit = signal<{ productId: string; focus: EditorFocus } | null>(null);
  readonly editorAnchor = signal<EditorAnchor | null>(null);
  readonly editorRow = computed(() => {
    const id = this.productEdit()?.productId;
    return id ? (this.rows().find((row) => row.id === id) ?? null) : null;
  });
  readonly savingIds = signal<ReadonlySet<string>>(new Set());
  readonly visibleIds = signal<ReadonlySet<string>>(new Set());
  readonly savingLists = signal(false);
  readonly busy = signal<'refresh' | 'margins' | 'discard' | 'schedule' | null>(null);
  readonly showPublish = signal(false);
  readonly showAddProduct = signal(false);
  readonly removingList = signal<VersionList | null>(null);
  readonly confirm = signal<Confirm>(null);
  readonly editingName = signal(false);
  readonly limit = signal(40);
  readonly pageSizes = [20, 40, 80, 100];
  readonly statusMap = VERSION_STATUS;

  readonly agent: AgentChatConfig;
  readonly canEdit: boolean;
  readonly canPublish: boolean;
  readonly canSend: boolean;

  readonly version = computed(() => this.detail()?.version ?? null);
  /** Borrador que se puede cambiar: uno programado solo se consulta. */
  readonly isDraft = computed(() => this.version()?.status === 'draft' && !this.version()?.scheduled_for);
  readonly isScheduled = computed(() => !!this.version()?.scheduled_for);
  /** El producto usa el lugar que dejan las listas; con muchas se angosta para que quepan. */
  readonly productWidth = computed(() => (this.visibleLists().length <= 2 ? 19 : this.visibleLists().length <= 4 ? 15 : 12.5));
  /** Ancho tope de la hoja: cada lista llega a 8rem para que la unidad quede junto a su precio. */
  readonly sheetWidth = computed(() => this.productWidth() + 18 + this.visibleLists().length * 8);
  /** Costos que Compras cambió y el borrador todavía no trae. */
  readonly pendingCosts = computed(() => (this.isDraft() ? (this.detail()?.stats.cost_pending ?? 0) : 0));
  readonly lists = computed(() => this.detail()?.lists ?? []);
  readonly visibleLists = computed(() => {
    const visible = this.visibleIds();
    const shown = this.lists().filter((list) => visible.has(list.id));
    return shown.length ? shown : this.lists();
  });
  readonly editableLists = computed(() => this.lists().filter((list) => list.editable));
  readonly marginTargets = computed(() => this.editableLists().filter((list) => list.margin_percent != null || !!list.product_margins));
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));
  readonly hiddenEditable = computed(() => {
    const visible = new Set(this.visibleLists().map((list) => list.id));
    return this.editableLists().filter((list) => !visible.has(list.id)).length;
  });

  /** Listas ocultas que también se recalculan al cambiar el costo base. */
  readonly hiddenMargin = computed(() => {
    const visible = new Set(this.visibleLists().map((list) => list.id));
    return this.marginTargets().filter((list) => !visible.has(list.id)).length;
  });

  /** Filtros de la hoja con su conteo; los que quedan en cero no estorban. */
  readonly sheetFilters = computed(() => {
    const stats = this.detail()?.stats;
    if (!stats) return [];
    const options: Array<{ key: SheetFilter; count: number; title: string; tone?: 'up' | 'down' }> = [
      { key: 'all', count: stats.products, title: 'Todos los productos' },
      { key: 'price_changed', count: stats.price_changed, title: 'Productos con algún precio distinto al vigente' },
      { key: 'cost_up', count: stats.cost_up, title: 'El costo subió contra el anterior', tone: 'up' },
      { key: 'cost_down', count: stats.cost_down, title: 'El costo bajó contra el anterior', tone: 'down' },
      { key: 'no_purchase', count: stats.no_purchase, title: 'Compras no ha dado costo' },
      { key: 'no_price', count: stats.no_price, title: 'Sin precio en ninguna lista' },
    ];
    return options.map((option) => ({ ...option, label: FILTER_LABELS[option.key] }));
  });

  readonly chips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    // Los demás filtros ya se ven marcados junto a «Listas».
    if (this.filter() === 'cost_pending') chips.push({ key: 'filter', label: FILTER_LABELS.cost_pending });
    if (this.search().trim()) chips.push({ key: 'search', label: `"${this.search().trim()}"` });
    return chips;
  });

  private versionId = '';
  private searchTimer?: ReturnType<typeof setTimeout>;
  private skipCommit = false;
  private alive = true;
  private pollTimer?: ReturnType<typeof setInterval>;
  private idSubscription?: Subscription;

  constructor(
    private readonly api: PriceListVersionService,
    private readonly toast: ToastService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly injector: Injector,
    private readonly dialog: MatDialog,
    private readonly host: ElementRef<HTMLElement>,
    auth: AuthService,
  ) {
    this.agent = priceAgentConfig(auth);
    this.canEdit = auth.hasPermission(PRICE_UPDATE_PERMISSIONS.update);
    this.canPublish = auth.hasPermission(PRICE_UPDATE_PERMISSIONS.publish);
    this.canSend = auth.hasPermission(PRICE_UPDATE_PERMISSIONS.send);
  }

  ngOnInit(): void {
    if (this.route.snapshot.queryParamMap.get('tab') === 'files') this.tab.set('files');
    // Un enlace del chat puede llevar a otro borrador sin salir de esta pantalla.
    this.idSubscription = this.route.paramMap.subscribe((params) => this.openVersion(params.get('id') ?? ''));
    // El scroll de la tabla no sube a window: se escucha en captura.
    document.addEventListener('scroll', this.onScrollCapture, true);
    this.pollTimer = setInterval(() => this.pollCosts(), POLL_MS);
  }

  ngOnDestroy(): void {
    this.alive = false;
    this.idSubscription?.unsubscribe();
    clearTimeout(this.searchTimer);
    clearInterval(this.pollTimer);
    document.removeEventListener('scroll', this.onScrollCapture, true);
  }

  // ---------------------------------------------------------------------------
  // Navegación, filtros y listas
  // ---------------------------------------------------------------------------

  private openVersion(id: string): void {
    if (id === this.versionId) return;
    this.versionId = id;
    this.detail.set(null);
    this.rows.set([]);
    this.page.set(1);
    this.search.set('');
    this.filter.set('all');
    this.closeEditor();
    this.loadDetail(true);
  }

  back(): void {
    this.router.navigate(['/price-updates']);
  }

  setTab(tab: Tab): void {
    this.tab.set(tab);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'files' ? 'files' : null },
      replaceUrl: true,
    });
  }

  applyFilter(key: string | null): void {
    const next = (key ?? 'all') as SheetFilter;
    this.filter.set(this.filter() === next ? 'all' : next);
    this.page.set(1);
    this.loadSheet();
  }

  onSearch(value: string): void {
    this.search.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.page.set(1);
      this.loadSheet();
    }, 280);
  }

  clearChip(key: string): void {
    if (key === 'filter') this.filter.set('all');
    if (key === 'search') this.search.set('');
    this.page.set(1);
    this.loadSheet();
  }

  clearAll(): void {
    this.filter.set('all');
    this.search.set('');
    this.page.set(1);
    this.loadSheet();
  }

  /** Rango visible en la paginación web ("41–80"). */
  readonly rangeStart = computed(() => (this.total() ? (this.page() - 1) * this.limit() + 1 : 0));
  readonly rangeEnd = computed(() => Math.min(this.page() * this.limit(), this.total()));

  setLimit(value: string): void {
    const size = Number(value);
    if (!this.pageSizes.includes(size) || size === this.limit()) return;
    this.limit.set(size);
    this.page.set(1);
    this.loadSheet();
  }

  prev(): void {
    if (this.page() <= 1) return;
    this.page.update((page) => page - 1);
    this.loadSheet();
  }

  next(): void {
    if (this.page() >= this.pageCount()) return;
    this.page.update((page) => page + 1);
    this.loadSheet();
  }

  onVisibleChange(ids: ReadonlySet<string>): void {
    this.visibleIds.set(ids);
    try {
      localStorage.setItem(VISIBLE_KEY, JSON.stringify([...ids]));
    } catch {
      /* sin almacenamiento local */
    }
    this.rebuildRows();
  }

  runRemoveList(list: VersionList): void {
    if (this.savingLists()) return;
    this.savingLists.set(true);
    this.api.removeList(this.versionId, list.id).subscribe({
      next: (detail) => {
        if (!this.alive) return;
        this.savingLists.set(false);
        this.removingList.set(null);
        this.detail.set(detail);
        this.page.set(1);
        this.loadSheet();
        this.toast.show(`${list.name} salió del borrador`, 'success');
      },
      error: (err) => {
        if (!this.alive) return;
        this.savingLists.set(false);
        this.removingList.set(null);
        this.toast.show(err?.error?.message || 'No se pudo quitar la lista', 'error');
      },
    });
  }

  /** El producto nuevo queda a la vista para ponerle precio. */
  onProductAdded(row: VersionRow): void {
    this.showAddProduct.set(false);
    this.filter.set('all');
    this.search.set(row.code);
    this.page.set(1);
    this.loadSheet();
    this.refreshStats();
    this.toast.show(`${row.name} agregado. Ponle su precio en la hoja.`, 'success');
  }

  /** Nombre o margen de una lista desde el engrane "Listas". */
  onListSave(event: ListSaveEvent): void {
    const current = this.detail();
    if (!current || !this.isDraft()) return event.done(false);
    this.savingLists.set(true);
    this.api.updateList(current.version.id, event.id, event.changes).subscribe({
      next: (detail) => {
        if (!this.alive) return;
        this.savingLists.set(false);
        this.detail.set(detail);
        this.rebuildRows();
        event.done(true);
        const marginChanged = event.changes.margin_percent !== undefined;
        this.toast.show(marginChanged ? 'Margen guardado. Usa Aplicar márgenes para recalcular precios.' : 'Lista guardada', 'success');
      },
      error: (err) => {
        if (!this.alive) return;
        this.savingLists.set(false);
        event.done(false);
        this.toast.show(err?.error?.message || 'No se pudo guardar la lista', 'error');
      },
    });
  }

  /** Agrega al borrador una lista existente o una nueva; queda visible y editable. */
  onListAdd(event: ListAddEvent): void {
    const current = this.detail();
    if (!current || !this.isDraft()) return event.done(false);
    const before = new Set(current.lists.map((list) => list.id));
    this.savingLists.set(true);
    this.api.addList(current.version.id, event.body).subscribe({
      next: (detail) => {
        if (!this.alive) return;
        this.savingLists.set(false);
        this.detail.set(detail);
        const added = detail.lists.filter((list) => !before.has(list.id)).map((list) => list.id);
        this.onVisibleChange(new Set([...this.visibleIds(), ...added]));
        this.loadSheet();
        event.done(true);
        this.toast.show('Lista agregada al borrador', 'success');
      },
      error: (err) => {
        if (!this.alive) return;
        this.savingLists.set(false);
        event.done(false);
        this.toast.show(err?.error?.message || 'No se pudo agregar la lista', 'error');
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Acciones del borrador
  // ---------------------------------------------------------------------------

  saveName(raw: string): void {
    this.editingName.set(false);
    const name = raw.trim();
    const current = this.version();
    if (!current || !name || name === current.name) return;
    this.api.update(current.id, { name }).subscribe({
      next: (detail) => this.detail.set(detail),
      error: (err) => this.toast.show(err?.error?.message || 'No se pudo renombrar', 'error'),
    });
  }

  refreshCosts(): void {
    if (this.busy()) return;
    this.busy.set('refresh');
    this.api.refresh(this.versionId).subscribe({
      next: (result) => {
        if (!this.alive) return;
        this.busy.set(null);
        this.detail.set(result.detail);
        const extra =
          result.added_products || result.added_prices
            ? ` · ${result.added_products} productos y ${result.added_prices} precios nuevos`
            : '';
        this.toast.show(`Costos de compra traídos al borrador${extra}`, 'success');
        if (this.filter() === 'cost_pending') {
          this.filter.set('all');
          this.page.set(1);
        }
        this.loadSheet();
      },
      error: (err) => {
        if (!this.alive) return;
        this.busy.set(null);
        this.toast.show(err?.error?.message || 'No se pudieron actualizar los costos', 'error');
      },
    });
  }

  /** Trae al borrador el costo nuevo de un producto; sus precios se recalculan con el margen. */
  pullCost(row: ViewRow): void {
    const pending = row.pending;
    if (!pending || this.busy() || this.isSaving(row.id)) return;
    this.markSaving(row.id, true);
    this.api.pullCost(this.versionId, pending.productId).subscribe({
      next: () => {
        if (!this.alive) return;
        this.markSaving(row.id, false);
        this.reloadRows();
        this.refreshStats();
      },
      error: (err) => {
        if (!this.alive) return;
        this.markSaving(row.id, false);
        this.toast.show(err?.error?.message || 'No se pudo traer el costo', 'error');
      },
    });
  }

  askMargins(): void {
    if (!this.marginTargets().length) {
      this.toast.show('Las listas de este borrador no tienen margen. Asígnalo en el engrane Listas.', 'info');
      return;
    }
    this.confirm.set('margins');
  }

  marginsDetail(): string {
    const labels = this.marginTargets()
      .map((list) => `${list.label} (${this.marginText(list).toLowerCase()})`)
      .join(', ');
    return `Listas: ${labels}. Los precios capturados a mano en esas listas se reemplazan.`;
  }

  runMargins(): void {
    if (this.busy()) return;
    this.busy.set('margins');
    this.api.applyMargins(this.versionId, this.marginTargets().map((list) => list.id)).subscribe({
      next: (result) => {
        if (!this.alive) return;
        this.busy.set(null);
        this.confirm.set(null);
        this.detail.set(result.detail);
        this.toast.show('Márgenes aplicados a todo el borrador', 'success');
        this.loadSheet();
      },
      error: (err) => {
        if (!this.alive) return;
        this.busy.set(null);
        this.toast.show(err?.error?.message || 'No se pudieron aplicar los márgenes', 'error');
      },
    });
  }

  runDiscard(): void {
    if (this.busy()) return;
    this.busy.set('discard');
    this.api.discard(this.versionId).subscribe({
      next: () => {
        this.busy.set(null);
        this.toast.show('Borrador descartado', 'success');
        this.router.navigate(['/price-updates']);
      },
      error: (err) => {
        this.busy.set(null);
        this.toast.show(err?.error?.message || 'No se pudo descartar', 'error');
      },
    });
  }

  onPublished(detail: VersionDetail): void {
    this.showPublish.set(false);
    this.detail.set(detail);
    if (detail.version.scheduled_for) {
      this.toast.show(`${detail.version.name} se publica sola el ${stampText(detail.version.scheduled_for)}`, 'success');
      this.loadSheet();
      return;
    }
    this.toast.show(`${detail.version.name} publicada`, 'success');
    void this.router.navigate(['/price-updates/lists']);
  }

  runUnschedule(): void {
    if (this.busy()) return;
    this.busy.set('schedule');
    this.api.unschedule(this.versionId).subscribe({
      next: (detail) => {
        if (!this.alive) return;
        this.busy.set(null);
        this.detail.set(detail);
        this.loadSheet();
        this.toast.show('Ya no está programada: puedes cambiarla', 'success');
      },
      error: (err) => {
        if (!this.alive) return;
        this.busy.set(null);
        this.toast.show(err?.error?.message || 'No se pudo quitar la programación', 'error');
        this.loadDetail(true);
      },
    });
  }

  scheduleText(): string {
    const at = this.version()?.scheduled_for;
    return at ? stampText(at) : '';
  }

  // ---------------------------------------------------------------------------
  // Edición en celdas
  // ---------------------------------------------------------------------------

  isSaving(productId: string): boolean {
    return this.savingIds().has(productId);
  }

  canEditCells(): boolean {
    return this.canEdit && this.isDraft();
  }

  isEditingCost(productId: string): boolean {
    return this.editing()?.productId === productId;
  }

  beginCost(row: ViewRow): void {
    if (!this.canEditCells() || this.isSaving(row.id)) return;
    this.editing.set({ productId: row.id, initial: editorValue(row.cost1) });
    this.focusEditor();
  }

  /** Abre la ventana del producto en la celda tocada (costo base o una lista). */
  openEditor(row: ViewRow, focus: EditorFocus): void {
    if (!this.canEditCells() || this.isSaving(row.id)) return;
    this.productEdit.set({ productId: row.id, focus });
    this.placeEditor();
  }

  /** Trae el costo nuevo de Compras desde la ventana del producto. */
  onEditorPull(row: ViewRow): void {
    this.closeEditor();
    this.pullCost(row);
  }

  closeEditor(): void {
    this.productEdit.set(null);
    this.editorAnchor.set(null);
  }

  onEditorSave(row: ViewRow, changes: ProductPriceChanges): void {
    this.closeEditor();
    let next: ViewRow = row;
    if (changes.average_cost !== undefined) {
      const average = changes.average_cost ?? rowAutomaticBase(row);
      next = this.withBase(row, average, average != null && !this.isPurchaseCost(row, average));
    }
    if (changes.note !== undefined) next = { ...next, note: changes.note ?? '' };
    const prices = [...next.prices];
    for (const change of changes.prices ?? []) {
      const index = prices.findIndex(
        (item) => item.price_list_id === change.price_list_id && item.product_uom_id === change.product_uom_id,
      );
      if (index >= 0) prices[index] = { ...prices[index], price: change.price };
      else prices.push({ ...change, previous_price: null });
    }
    this.replaceRow(refreshView({ ...next, prices }, this.visibleLists()));
    this.saveRow(row.id, changes, row);
  }

  private isPurchaseCost(row: ViewRow, cost: number): boolean {
    return row.purchaseCost != null && Math.abs(row.purchaseCost - cost) <= 0.0001;
  }

  /** Cambia el costo base; solo si es distinto se recalculan las listas con margen (igual que el backend). */
  private withBase(row: ViewRow, average: number | null, averageManual: boolean): ViewRow {
    const next: ViewRow = { ...row, average, averageManual };
    const changed = average != null && (row.average == null || Math.abs(average - row.average) > 0.0001);
    return changed ? applyMarginPrices(next, this.editableLists()) : next;
  }

  /** Recoloca la ventana si la tabla o la pantalla se mueven. */
  @HostListener('window:resize')
  onViewportMove(): void {
    if (this.productEdit()) this.placeEditor();
  }

  private readonly onScrollCapture = () => this.onViewportMove();

  private rightLimit(): number {
    return this.host.nativeElement.getBoundingClientRect().right || window.innerWidth;
  }

  private placeEditor(): void {
    const edit = this.productEdit();
    if (!edit) return;
    // La tabla y las tarjetas existen a la vez; solo una está visible.
    const cell = Array.from(document.querySelectorAll<HTMLElement>(`[data-edit-row="${edit.productId}"]`)).find(
      (item) => item.dataset['editField'] === edit.focus && item.offsetParent !== null,
    );
    if (!cell) return;
    // Se ancla a la celda completa para no tapar las otras unidades del renglón.
    const rect = (cell.closest('td') ?? cell).getBoundingClientRect();
    // Una unidad o dos: cada una lleva precio y cambio.
    const uoms = this.editorRow()?.uoms.length ?? 1;
    // Con el chat de IA abierto la hoja termina antes que la ventana.
    const limit = this.rightLimit();
    const width = Math.min(uoms > 1 ? 860 : 640, limit - 16);
    const center = rect.left + rect.width / 2;
    const left = Math.min(Math.max(center - width / 2, 8), limit - width - 8);
    const spaceBelow = window.innerHeight - rect.bottom - 18;
    const spaceAbove = rect.top - 18;
    const above = spaceBelow < 380 && spaceAbove > spaceBelow;
    const maxHeight = Math.min(Math.max(above ? spaceAbove : spaceBelow, 300), 620, window.innerHeight - 16);
    // Con la celda fuera de la vista, la ventana se queda dentro de la pantalla.
    const top = above
      ? Math.min(Math.max(rect.top - 10, maxHeight + 8), window.innerHeight - 8)
      : Math.max(Math.min(rect.bottom + 10, window.innerHeight - maxHeight - 8), 8);
    const caret = Math.min(Math.max(center - left, 18), width - 18);
    this.editorAnchor.set({ top, left, above, maxHeight, width, caret });
  }

  onEditorKey(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      (event.target as HTMLInputElement).blur();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.skipCommit = true;
      this.editing.set(null);
      (event.target as HTMLInputElement).blur();
    }
  }

  /** Corrige a mano la última compra. Solo mueve el costo base si nadie lo ha capturado. */
  commitCost(row: ViewRow, raw: string): void {
    const edit = this.editing();
    if (this.skipCommit || edit?.productId !== row.id) {
      this.skipCommit = false;
      return;
    }
    this.editing.set(null);
    const parsed = parseAmount(raw);
    if (parsed === 'invalid') {
      this.toast.show('Escribe un costo válido', 'error');
      return;
    }
    if (parsed === row.cost1) return;

    const average = row.averageManual ? row.average : rowAutomaticBase(row, parsed);
    const next = this.withBase({ ...row, cost1: parsed }, average, row.averageManual);
    this.replaceRow(refreshView(next, this.visibleLists()));
    this.saveRow(row.id, { cost_1: parsed }, row);
  }

  /** Lista cuyo nombre se ve en el encabezado (toque en iPad o clic). */
  readonly openListTip = signal<string | null>(null);

  toggleListTip(listId: string, event: Event): void {
    event.stopPropagation();
    this.openListTip.update((current) => (current === listId ? null : listId));
  }

  @HostListener('document:click')
  closeListTip(): void {
    if (this.openListTip()) this.openListTip.set(null);
  }

  listTip(list: VersionList): string {
    const margin = this.marginText(list) === 'Sin margen' ? 'Sin margen' : `Margen ${this.marginText(list).toLowerCase()}`;
    return `${list.name} · ${margin}`;
  }

  marginText(list: VersionList): string {
    if (list.margin_percent == null) return list.product_margins ? 'Por producto' : 'Sin margen';
    return `${Number(list.margin_percent)}%`;
  }

  validity(): string {
    const version = this.version();
    return version ? validityText(version.valid_from, version.valid_to, version.valid_from_time) : '';
  }

  /** Menú al dar clic en el nombre del producto (igual que en Inventario). */
  readonly productMenu = signal<{ productId: string; x: number; y: number } | null>(null);

  openProductMenu(event: MouseEvent, row: ViewRow): void {
    event.stopPropagation();
    const menuWidth = 240;
    const x = Math.min(event.clientX, this.rightLimit() - menuWidth - 8);
    const y = Math.min(event.clientY + 6, window.innerHeight - 60);
    const current = this.productMenu();
    this.productMenu.set(current?.productId === row.id ? null : { productId: row.id, x, y });
  }

  openProductConfig(productId: string): void {
    this.productMenu.set(null);
    this.dialog
      .open(ProductDetailModalComponent, {
        ...PRODUCT_DETAIL_DIALOG_CONFIG,
        data: { product: { id: productId }, isNew: false },
      })
      .afterClosed()
      .subscribe((changed) => {
        if (changed === true) this.loadSheet();
      });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClickMenu(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.pv-row-menu, .name-btn')) return;
    this.productMenu.set(null);
  }

  trendTitle(row: ViewRow): string {
    const prior = row.cost2 == null ? '' : ` · Compra anterior ${row.cost2Text} (${row.purchase2Title})`;
    return `${row.trendLabel} · ${row.purchase1Title}${prior}`;
  }

  slotTitle(slot: ViewSlot): string {
    const parts = [slot.uomTitle];
    if (slot.price == null && slot.current != null) parts.push(`Precio actual del catálogo: ${slot.currentText}. Esta versión aún no lo cambia`);
    if (slot.changed) parts.push(`Antes: ${slot.previousText}`);
    if (slot.manual) parts.push(`Capturado a mano · por margen sería ${slot.calculated?.toFixed(2)}`);
    return parts.join(' · ');
  }

  // ---------------------------------------------------------------------------
  // Carga
  // ---------------------------------------------------------------------------

  loadDetail(withSheet: boolean): void {
    this.loading.set(true);
    this.api.detail(this.versionId).subscribe({
      next: (detail) => {
        if (!this.alive) return;
        this.detail.set(detail);
        this.initVisible(detail);
        this.loading.set(false);
        if (withSheet) this.loadSheet();
      },
      error: (err) => {
        if (!this.alive) return;
        this.loading.set(false);
        this.toast.show(err?.status === 404 ? 'La versión no existe' : 'No se pudo cargar la versión', 'error');
        if (err?.status === 404) this.router.navigate(['/price-updates']);
      },
    });
  }

  private loadSheet(): void {
    this.sheetLoading.set(true);
    this.editing.set(null);
    this.closeEditor();
    this.api
      .sheet(this.versionId, { page: this.page(), limit: this.limit(), search: this.search(), filter: this.filter() })
      .subscribe({
        next: (sheet) => {
          if (!this.alive) return;
          this.rows.set(sheet.data.map((row) => toView(row, this.visibleLists())));
          this.total.set(sheet.meta.total);
          this.sheetLoading.set(false);
        },
        error: () => {
          if (!this.alive) return;
          this.sheetLoading.set(false);
          this.toast.show('No se pudo cargar la hoja', 'error');
        },
      });
  }

  /** Vuelve a leer la página sin cerrar la ventana abierta ni mostrar carga. */
  private reloadRows(): void {
    const page = this.page();
    this.api
      .sheet(this.versionId, { page, limit: this.limit(), search: this.search(), filter: this.filter() })
      .subscribe({
        next: (sheet) => {
          if (!this.alive || this.page() !== page) return;
          const fresh = new Map(sheet.data.map((row) => [row.id, row]));
          const busy = this.savingIds();
          const open = this.productEdit()?.productId;
          this.rows.update((rows) =>
            rows.map((row) => {
              const next = fresh.get(row.id);
              return next && !busy.has(row.id) && row.id !== open ? toView(next, this.visibleLists()) : row;
            }),
          );
        },
      });
  }

  /** Compras captura mientras se revisa el borrador: se avisa qué cambió, sin mover costos ni precios. */
  private pollCosts(): void {
    // Una programada se vuelve vigente sola: se relee para que la pantalla lo diga.
    if (this.isScheduled() && !document.hidden && !this.busy()) return this.refreshStats();
    if (document.hidden || !this.isDraft() || this.tab() === 'files' || this.busy() || this.sheetLoading()) return;
    if (this.savingLists() || this.editing() || this.productEdit() || this.savingIds().size) return;
    this.reloadRows();
    this.refreshStats();
  }

  /** Recarga solo los conteos (después de guardar celdas). */
  private refreshStats(): void {
    this.api.detail(this.versionId).subscribe({
      next: (detail) => {
        if (!this.alive) return;
        const current = this.detail();
        // Conserva las listas editables locales si el engrane está guardando.
        this.detail.set(this.savingLists() && current ? { ...detail, lists: current.lists } : detail);
      },
    });
  }

  private initVisible(detail: VersionDetail): void {
    const ids = new Set(detail.lists.map((list) => list.id));
    let stored: string[] = [];
    try {
      stored = JSON.parse(localStorage.getItem(VISIBLE_KEY) || '[]');
    } catch {
      stored = [];
    }
    const kept = stored.filter((id) => ids.has(id));
    // En un borrador, lo que se modifica siempre se ve.
    for (const list of detail.lists) if (list.editable && !kept.includes(list.id)) kept.push(list.id);
    this.visibleIds.set(new Set(kept.length ? kept : [...ids]));
  }

  private rebuildRows(): void {
    const lists = this.visibleLists();
    this.rows.update((rows) => rows.map((row) => refreshView(row, lists)));
  }

  private saveRow(
    productId: string,
    body: Parameters<PriceListVersionService['updateRow']>[2],
    previous: ViewRow,
  ): void {
    this.markSaving(productId, true);
    this.api.updateRow(this.versionId, productId, body).subscribe({
      next: (saved) => {
        if (!this.alive) return;
        this.markSaving(productId, false);
        this.replaceRow(toView(saved, this.visibleLists()));
        this.refreshStats();
        // El precio de otros productos sale de este: se vuelven a leer.
        if (saved.dependents?.length) this.reloadRows();
      },
      error: (err) => {
        if (!this.alive) return;
        this.markSaving(productId, false);
        this.replaceRow(previous);
        this.toast.show(err?.error?.message || 'No se pudo guardar', 'error');
      },
    });
  }

  private replaceRow(row: ViewRow): void {
    this.rows.update((rows) => rows.map((item) => (item.id === row.id ? row : item)));
  }

  private markSaving(productId: string, saving: boolean): void {
    this.savingIds.update((current) => {
      const next = new Set(current);
      if (saving) next.add(productId);
      else next.delete(productId);
      return next;
    });
  }

  /** Enfoca el editor visible (la tabla y las tarjetas existen a la vez; una está oculta). */
  private focusEditor(): void {
    afterNextRender(
      () => {
        const editors = Array.from(document.querySelectorAll<HTMLInputElement>('.pv-editor'));
        const editor = editors.find((item) => item.offsetParent !== null) ?? editors[0];
        editor?.focus();
        editor?.select();
      },
      { injector: this.injector },
    );
  }
}
