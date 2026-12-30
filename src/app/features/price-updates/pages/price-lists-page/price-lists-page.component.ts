import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { SUBMODULES } from '../../../../core/config/submodules';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { PriceListFormatDialogComponent } from '../../components/price-list-format-dialog/price-list-format-dialog.component';
import { PriceUpdateTabsComponent } from '../../components/section-tabs/section-tabs.component';
import { SendDialogComponent } from '../../components/send-dialog/send-dialog.component';
import { SendLogComponent } from '../../components/send-log/send-log.component';
import { PRICE_UPDATE_PERMISSIONS } from '../../config/permissions.config';
import { FileFormat, PriceListCard, SendLog } from '../../models/price-list-file.model';
import { PriceListFileService } from '../../services/price-list-file.service';
import { shortDate, stampText, validityText } from '../../utils/price-update-calc';
import { saveBlob } from '../../utils/version-status';

type CardFilter = 'pending' | 'format' | 'draft';

const FILTERS: Record<CardFilter, (list: PriceListCard) => boolean> = {
  pending: (list) => pendingCustomers(list) > 0,
  format: (list) => list.has_format || list.customer_formats > 0,
  draft: (list) => !!list.draft,
};

/** Envío de listas: todas las listas activas con los precios en uso, haya o no borrador. */
@Component({
  selector: 'app-price-lists-page',
  imports: [
    RouterLink,
    PageHeaderComponent,
    StatStripComponent,
    PriceUpdateTabsComponent,
    SendDialogComponent,
    SendLogComponent,
    PriceListFormatDialogComponent,
  ],
  templateUrl: './price-lists-page.component.html',
  styleUrl: './price-lists-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PriceListsPageComponent {
  private readonly api = inject(PriceListFileService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  readonly canSend = this.auth.hasPermission(PRICE_UPDATE_PERMISSIONS.send);
  readonly canFormat = this.canSend && this.auth.hasFeature(SUBMODULES.aiAssistant);

  readonly cards = signal<PriceListCard[]>([]);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly logs = signal<SendLog[]>([]);
  readonly loadingLogs = signal(true);
  readonly search = signal('');
  readonly filter = signal<CardFilter | null>(null);
  readonly downloading = signal<string | null>(null);
  readonly sending = signal<PriceListCard | null>(null);
  readonly formatting = signal<PriceListCard | null>(null);

  readonly rows = computed(() => {
    const term = normalize(this.search());
    const filter = this.filter();
    return this.cards().filter(
      (list) => (!filter || FILTERS[filter](list)) && (!term || normalize(`${list.label} ${list.name}`).includes(term)),
    );
  });

  readonly stats = computed<StatStripItem[]>(() => {
    const cards = this.cards();
    const count = (key: CardFilter) => cards.filter(FILTERS[key]).length;
    const waiting = cards.reduce((sum, list) => sum + pendingCustomers(list), 0);
    return [
      { key: null, label: 'Listas', count: cards.length, meta: 'Activas' },
      { key: 'pending', label: 'Por enviar', count: count('pending'), meta: waiting ? `${waiting} clientes sin los precios nuevos` : 'Nada pendiente' },
      { key: 'format', label: 'Con formato propio', count: count('format'), meta: 'De la lista o de un cliente' },
      { key: 'draft', label: 'En borrador', count: count('draft'), meta: 'Se envían los precios en uso' },
    ];
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loadCards();
    this.loadLogs();
  }

  loadCards(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.overview().subscribe({
      next: (cards) => {
        this.cards.set(cards);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(!this.cards().length);
        if (this.cards().length) this.toast.show('No se pudieron actualizar las listas', 'error');
      },
    });
  }

  applyFilter(key: string | null): void {
    this.filter.set(this.filter() === key ? null : (key as CardFilter | null));
  }

  clearFilters(): void {
    this.search.set('');
    this.filter.set(null);
  }

  download(list: PriceListCard, format: FileFormat): void {
    if (this.downloading()) return;
    this.downloading.set(`${list.id}:${format}`);
    this.api.export(list.id, format).subscribe({
      next: (response) => {
        this.downloading.set(null);
        if (response.body) saveBlob(response.body, response.headers.get('Content-Disposition'), `lista-${list.label}.${format}`);
        this.loadLogs();
      },
      error: () => {
        this.downloading.set(null);
        this.toast.show('No se pudo generar el archivo', 'error');
      },
    });
  }

  readonly stampText = stampText;

  short(value: string | null): string {
    return shortDate(value);
  }

  /** De dónde salen los precios en uso. */
  sourceText(list: PriceListCard): string {
    if (!list.version) return 'Precios en uso';
    const { name, valid_from, valid_to, expired } = list.version;
    return `${name} · ${expired ? `venció ${shortDate(valid_to)}` : validityText(valid_from, valid_to)}`;
  }

  formatText(list: PriceListCard): string {
    const parts = [];
    if (list.has_format) parts.push('Formato propio');
    if (list.customer_formats) {
      parts.push(`${list.customer_formats} ${list.customer_formats === 1 ? 'cliente con formato' : 'clientes con formato'}`);
    }
    return parts.join(' · ');
  }

  private loadLogs(): void {
    this.loadingLogs.set(true);
    this.api.sends().subscribe({
      next: (logs) => {
        this.logs.set(logs);
        this.loadingLogs.set(false);
      },
      error: () => this.loadingLogs.set(false),
    });
  }
}

/** Clientes con correo que aún no reciben los precios publicados. */
function pendingCustomers(list: PriceListCard): number {
  return list.version ? Math.max(0, list.customer_count - list.missing_email - list.sent_count) : 0;
}

function normalize(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();
}
