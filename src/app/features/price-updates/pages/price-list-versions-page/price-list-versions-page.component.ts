import { ChangeDetectionStrategy, Component, OnInit, Signal, computed, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { AgentChatComponent } from '../../../../core/components/agent-chat/agent-chat.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { NewVersionDialogComponent } from '../../components/new-version-dialog/new-version-dialog.component';
import { PriceUpdateTabsComponent } from '../../components/section-tabs/section-tabs.component';
import { PriceListGuideComponent } from '../../components/price-list-guide/price-list-guide.component';
import { priceAgentConfig } from '../../config/agent.config';
import type { AgentChatConfig } from '../../../../core/components/agent-chat/agent-chat.model';
import { PRICE_UPDATE_PERMISSIONS } from '../../config/permissions.config';
import {
  VersionDetail,
  VersionDisplayStatus,
  VersionListResponse,
  VersionSummary,
} from '../../models/price-list-version.model';
import { PriceListVersionService } from '../../services/price-list-version.service';
import { shortDate, stampText, validityText } from '../../utils/price-update-calc';
import { VERSION_STATUS } from '../../utils/version-status';

type StatusFilter = VersionDisplayStatus | null;

/** Listado de versiones de listas de precio y pestaña de instrucciones. */
@Component({
  selector: 'app-price-list-versions-page',
  standalone: true,
  imports: [RouterLink, PriceUpdateTabsComponent, AgentChatComponent, PageHeaderComponent, StatStripComponent, NewVersionDialogComponent, PriceListGuideComponent],
  templateUrl: './price-list-versions-page.component.html',
  styleUrl: './price-list-versions-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PriceListVersionsPageComponent implements OnInit {
  readonly versions = signal<VersionSummary[]>([]);
  readonly priceLists = signal<VersionListResponse['price_lists']>([]);
  readonly loading = signal(true);
  readonly filter = signal<StatusFilter>(null);
  readonly showNew = signal(false);
  readonly tab: Signal<'versions' | 'guide'>;
  readonly agent: AgentChatConfig;
  readonly canEdit: boolean;
  readonly status = VERSION_STATUS;

  readonly published = computed(() => this.versions().filter((row) => row.status === 'published'));
  readonly drafts = computed(() => this.versions().filter((row) => row.status === 'draft'));
  private readonly labels = computed(() => new Map(this.priceLists().map((list) => [list.id, list])));
  readonly rows = computed(() => {
    const filter = this.filter();
    if (!filter) return this.versions();
    return this.versions().filter((row) =>
      filter === 'active' ? row.status === 'published' : filter === 'draft' ? row.status === 'draft' : row.display_status === filter,
    );
  });

  readonly stats = computed<StatStripItem[]>(() => {
    const published = this.published();
    const drafts = this.drafts();
    const expired = published.filter((row) => row.display_status === 'expired').length;
    const scheduled = drafts.filter((row) => row.scheduled_for).length;
    const history = this.versions().length - published.length - drafts.length;
    return [
      { key: null, label: 'Versiones', count: this.versions().length, meta: plural(this.priceLists().length, 'lista activa', 'listas activas') },
      {
        key: 'active',
        label: 'Vigentes',
        count: published.length,
        meta: expired
          ? `${expired} con vigencia vencida`
          : published.length
            ? plural(countLists(published), 'lista', 'listas')
            : 'Publica tu primera versión',
        tone: expired ? 'late' : published.length ? 'good' : 'default',
      },
      {
        key: 'draft',
        label: 'Borradores',
        count: drafts.length,
        meta: scheduled
          ? plural(scheduled, 'programado', 'programados')
          : drafts.length
            ? `${plural(countLists(drafts), 'lista', 'listas')} en edición`
            : 'Sin borradores abiertos',
      },
      { key: 'superseded', label: 'Historial', count: history, meta: 'Versiones reemplazadas' },
    ];
  });

  constructor(
    private readonly api: PriceListVersionService,
    private readonly toast: ToastService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    auth: AuthService,
  ) {
    const params = toSignal(this.route.queryParamMap);
    this.tab = computed(() => (params()?.get('tab') === 'guide' ? 'guide' : 'versions'));
    this.agent = priceAgentConfig(auth);
    this.canEdit = auth.hasPermission(PRICE_UPDATE_PERMISSIONS.update);
  }

  ngOnInit(): void {
    this.load();
  }

  applyFilter(key: string | null): void {
    this.filter.set(this.filter() === key ? null : (key as StatusFilter));
  }

  onCreated(detail: VersionDetail): void {
    this.showNew.set(false);
    this.toast.show(`Borrador "${detail.version.name}" listo con ${plural(detail.stats.products, 'producto', 'productos')}`, 'success');
    this.router.navigate(['/price-updates', detail.version.id]);
  }

  open(row: VersionSummary): void {
    this.router.navigate(['/price-updates', row.id]);
  }

  short(value: string | null): string {
    return shortDate(value);
  }

  validity(row: VersionSummary): string {
    return validityText(row.valid_from, row.valid_to, row.valid_from_time);
  }

  /** Las primeras listas por su clave: "L2, L7 y 3 más". */
  listsText(row: VersionSummary): string {
    const labels = row.price_list_ids.map((id) => this.labels().get(id)?.label).filter(Boolean);
    if (labels.length !== row.price_list_ids.length || labels.length > 4) {
      const shown = labels.slice(0, 3);
      const rest = row.price_list_ids.length - shown.length;
      return shown.length ? `${shown.join(', ')} y ${rest} más` : plural(rest, 'lista', 'listas');
    }
    return labels.join(', ');
  }

  listNames(row: VersionSummary): string {
    return row.price_list_ids.map((id) => this.labels().get(id)?.name ?? 'Lista inactiva').join(' · ');
  }

  dateLine(row: VersionSummary): string {
    if (row.scheduled_for) {
      const by = row.scheduled_by_name ? ` · ${row.scheduled_by_name}` : '';
      return row.schedule_late ? 'Atrasada: no se ha podido publicar' : `Se publica ${stampText(row.scheduled_for)}${by}`;
    }
    if (row.status === 'draft') {
      return `Creada ${shortDate(row.created_at)}${row.created_by_name ? ` · ${row.created_by_name}` : ''}`;
    }
    return `Publicada ${shortDate(row.published_at)}${row.published_by_name ? ` · ${row.published_by_name}` : ''}`;
  }

  load(): void {
    this.loading.set(true);
    this.api.list().subscribe({
      next: (response) => {
        this.versions.set(response.data);
        this.priceLists.set(response.price_lists);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.show('No se pudieron cargar las versiones', 'error');
      },
    });
  }
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function countLists(versions: VersionSummary[]): number {
  return new Set(versions.flatMap((row) => row.price_list_ids)).size;
}
