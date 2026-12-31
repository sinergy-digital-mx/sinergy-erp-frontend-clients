import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule, Sparkles } from 'lucide-angular';
import { Subscription } from 'rxjs';
import { ListPagerComponent, PageChange, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { MARKETING_PERMISSIONS } from '../../config/permissions.config';
import type { CampaignRow, CampaignsPage } from '../../models/bulk-email.model';
import { BulkEmailService } from '../../services/bulk-email.service';
import { CAMPAIGN_STATUSES, count, percent, stamp } from '../../utils/bulk-email-format.util';

@Component({
  selector: 'app-email-campaigns',
  imports: [ListPagerComponent, LucideAngularModule, RouterLink, SearchComponent, StatStripComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campaigns.component.html',
  styleUrl: './campaigns.component.scss',
})
export class CampaignsComponent {
  private readonly api = inject(BulkEmailService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  readonly canCreate = inject(AuthService).hasPermission(MARKETING_PERMISSIONS.create);

  readonly Sparkles = Sparkles;
  readonly statuses = CAMPAIGN_STATUSES;
  readonly count = count;
  readonly percent = percent;

  readonly status = signal('');
  readonly search = signal('');
  readonly page = signal(1);
  readonly limit = signal(50);
  readonly result = signal<CampaignsPage | null>(null);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly hasFilters = computed(() => !!(this.status() || this.search()));

  readonly stats = computed<StatStripItem[]>(() => {
    const result = this.result();
    if (!result) return [];
    const { stats, recent } = result;
    return [
      { key: 'draft', label: 'Borradores', count: stats.draft, meta: 'Sin enviar' },
      { key: 'scheduled', label: 'Programadas', count: stats.scheduled, meta: 'Salen solas a su hora' },
      { key: 'active', label: 'En curso', count: stats.active, meta: 'Enviándose o detenidas' },
      { key: 'sent', label: 'Terminadas', count: stats.sent, meta: 'Enviadas o canceladas' },
      {
        key: 'recent',
        label: 'Correos en 30 días',
        count: count(recent.sent),
        meta: recent.delivered ? `${percent(recent.opened, recent.sent)} abiertos · ${count(recent.unsubscribed)} bajas` : 'Entre todas las campañas',
        clickable: false,
      },
    ];
  });

  private request?: Subscription;

  constructor() {
    this.load();
    // Mientras algo se envía, los números avanzan solos.
    const timer = setInterval(() => {
      if (!document.hidden && !this.loading() && this.result()?.data.some((row) => row.status === 'sending')) this.load();
    }, 10_000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      this.request?.unsubscribe();
    });
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.failed.set(false);
    this.request = this.api
      .campaigns({ page: this.page(), limit: this.limit(), search: this.search(), status: this.status() })
      .subscribe({
        next: (result) => {
          this.result.set(result);
          this.loading.set(false);
        },
        error: (error) => {
          this.loading.set(false);
          this.failed.set(!this.result());
          this.toast.error(resolveHttpErrorMessage(error, 'No se pudieron cargar las campañas'));
        },
      });
  }

  filterStatus(key: string | null): void {
    this.status.set(key === this.status() ? '' : (key ?? ''));
    this.firstPage();
  }

  filterSearch(value: string | null): void {
    this.search.set(value?.trim() ?? '');
    this.firstPage();
  }

  clear(): void {
    this.status.set('');
    this.search.set('');
    this.firstPage();
  }

  goTo(change: PageChange): void {
    this.limit.set(change.limit);
    this.page.set(change.page);
    this.load();
  }

  /** Abre el editor y la IA empieza con lo que se escribió aquí. */
  design(event: Event, idea: string): void {
    event.preventDefault();
    void this.router.navigate(['/marketing/nueva'], { state: { prompt: idea.trim() } });
  }

  open(row: CampaignRow): void {
    void this.router.navigate(['/marketing', row.id]);
  }

  when(row: CampaignRow): string {
    if (row.status === 'scheduled') return `Sale ${stamp(row.scheduled_at)}`;
    if (row.started_at) return stamp(row.started_at);
    return `Editado ${stamp(row.updated_at)}`;
  }

  progress(row: CampaignRow): string {
    const { sent, total } = row.counts;
    if (!total) return '—';
    return row.status === 'sent' ? count(sent) : `${count(sent)} de ${count(total)}`;
  }

  private firstPage(): void {
    this.page.set(1);
    this.load();
  }
}
