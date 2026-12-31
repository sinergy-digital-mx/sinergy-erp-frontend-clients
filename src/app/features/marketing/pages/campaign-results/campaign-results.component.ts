import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule, Copy, Eye, Pause, Play, TriangleAlert } from 'lucide-angular';
import { Subscription } from 'rxjs';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { ListPagerComponent, PageChange, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { PreviewDialogComponent } from '../../components/preview-dialog/preview-dialog.component';
import { MARKETING_PERMISSIONS } from '../../config/permissions.config';
import type { CampaignDetail, CampaignRecipient, Page } from '../../models/bulk-email.model';
import { BulkEmailService, CampaignAction } from '../../services/bulk-email.service';
import { CAMPAIGN_STATUSES, count, percent, recipientState, stamp } from '../../utils/bulk-email-format.util';

const SOURCES = { customer: 'Cliente', lead: 'Prospecto', extra: 'Agregado a mano' } as const;

/** Avance y resultados de una campaña que ya se envió, se envía o está programada. */
@Component({
  selector: 'app-campaign-results',
  imports: [ListPagerComponent, LucideAngularModule, RouterLink, SearchComponent, StatStripComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campaign-results.component.html',
  styleUrl: './campaign-results.component.scss',
})
export class CampaignResultsComponent {
  private readonly api = inject(BulkEmailService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly initial = input.required<CampaignDetail>();
  /** Volvió a borrador: la página abre el editor. */
  readonly changed = output<CampaignDetail>();

  readonly icons = { Copy, Eye, Pause, Play, TriangleAlert };
  readonly statuses = CAMPAIGN_STATUSES;
  readonly sources = SOURCES;
  readonly state = recipientState;
  readonly stamp = stamp;
  readonly canCreate = this.auth.hasPermission(MARKETING_PERMISSIONS.create);
  readonly canSend = this.auth.hasPermission(MARKETING_PERMISSIONS.send);

  readonly campaign = signal<CampaignDetail | null>(null);
  readonly filter = signal('');
  readonly search = signal('');
  readonly page = signal(1);
  readonly limit = signal(50);
  readonly result = signal<Page<CampaignRecipient> | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);

  readonly stats = computed<StatStripItem[]>(() => {
    const campaign = this.campaign();
    if (!campaign) return [];
    const { counts, tracking } = campaign;
    const share = (value: number) => `${percent(value, counts.sent)} de los enviados`;
    const seen = tracking || counts.delivered > 0;
    const problems = counts.failed + counts.bounced + counts.complained;
    return [
      { key: 'sent', label: 'Enviados', count: count(counts.sent), meta: counts.pending ? `Faltan ${count(counts.pending)}` : `De ${count(counts.total)}` },
      ...(seen
        ? ([
            { key: 'delivered', label: 'Entregados', count: count(counts.delivered), meta: share(counts.delivered) },
            { key: 'opened', label: 'Abiertos', count: count(counts.opened), meta: share(counts.opened), info: 'Es aproximado: algunos correos se abren sin avisar y otros programas los abren solos.' },
            { key: 'clicked', label: 'Clics', count: count(counts.clicked), meta: share(counts.clicked) },
          ] as StatStripItem[])
        : []),
      { key: 'problem', label: 'Con problema', count: count(problems), meta: problems ? 'No llegaron o se quejaron' : 'Ninguno', tone: problems ? 'late' : 'default' },
      { key: 'unsubscribed', label: 'Bajas', count: count(counts.unsubscribed), meta: 'Pidieron no recibir más' },
      ...(counts.skipped ? [{ key: 'skipped', label: 'Omitidos', count: count(counts.skipped), meta: 'No se les mandó' }] : []),
    ];
  });
  readonly progress = computed(() => {
    const counts = this.campaign()?.counts;
    return counts?.total ? Math.round(((counts.total - counts.pending) / counts.total) * 100) : 0;
  });
  readonly notice = computed(() => {
    const campaign = this.campaign();
    if (!campaign) return '';
    if (campaign.status === 'scheduled') return `Saldrá sola el ${stamp(campaign.scheduled_at)} a ${count(campaign.counts.total)} correos.`;
    return campaign.notice ?? '';
  });

  private request?: Subscription;
  private refreshing?: Subscription;

  constructor() {
    effect(() => {
      const initial = this.initial();
      untracked(() => {
        this.campaign.set(initial);
        this.load();
      });
    });
    const timer = setInterval(() => {
      if (!document.hidden && ['sending', 'scheduled'].includes(this.campaign()?.status ?? '')) this.refresh();
    }, 8000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      this.request?.unsubscribe();
      this.refreshing?.unsubscribe();
    });
  }

  load(): void {
    const id = this.campaign()?.id;
    if (!id) return;
    this.request?.unsubscribe();
    this.loading.set(true);
    this.request = this.api.recipients(id, { page: this.page(), limit: this.limit(), search: this.search(), status: this.filter() }).subscribe({
      next: (result) => {
        this.result.set(result);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.showError(error, 'No se pudo cargar la lista');
      },
    });
  }

  refresh(): void {
    const id = this.campaign()?.id;
    if (!id) return;
    this.refreshing?.unsubscribe();
    // Si falla un refresco automático no se avisa: el siguiente lo intenta otra vez.
    this.refreshing = this.api.campaign(id).subscribe({ next: (campaign) => this.apply(campaign), error: () => undefined });
  }

  select(key: string | null): void {
    this.filter.set(key === this.filter() ? '' : (key ?? ''));
    this.firstPage();
  }

  filterSearch(value: string | null): void {
    this.search.set(value?.trim() ?? '');
    this.firstPage();
  }

  clear(): void {
    this.filter.set('');
    this.search.set('');
    this.firstPage();
  }

  goTo(change: PageChange): void {
    this.limit.set(change.limit);
    this.page.set(change.page);
    this.load();
  }

  act(action: CampaignAction): void {
    const campaign = this.campaign();
    if (!campaign || this.busy()) return;
    this.busy.set(true);
    this.api.act(campaign.id, action).subscribe({
      next: () => {
        this.busy.set(false);
        this.refresh();
      },
      error: (error) => {
        this.busy.set(false);
        this.refresh();
        this.showError(error, 'No se pudo cambiar la campaña');
      },
    });
  }

  cancel(): void {
    const campaign = this.campaign();
    if (!campaign) return;
    const scheduled = campaign.status === 'scheduled';
    this.dialog
      .open(AlertDialogComponent, {
        width: '420px',
        maxWidth: '92vw',
        data: {
          type: 'warning',
          title: scheduled ? 'Quitar la programación' : 'Cancelar la campaña',
          message: scheduled
            ? 'Vuelve a borrador y la puedes editar.'
            : `Ya no se mandan los ${count(campaign.counts.pending)} que faltan. Los ${count(campaign.counts.sent)} enviados no se pueden recuperar.`,
          text_accept: scheduled ? 'Quitar' : 'Cancelar campaña',
          text_cancel: 'Volver',
        },
      })
      .afterClosed()
      .subscribe((accepted) => accepted && this.act('cancel'));
  }

  duplicate(): void {
    const campaign = this.campaign();
    if (!campaign || this.busy()) return;
    this.busy.set(true);
    this.api.duplicate(campaign.id).subscribe({
      next: ({ id }) => {
        this.busy.set(false);
        this.toast.success('Copia creada como borrador');
        void this.router.navigate(['/marketing', id]);
      },
      error: (error) => {
        this.busy.set(false);
        this.showError(error, 'No se pudo duplicar');
      },
    });
  }

  seeEmail(): void {
    const campaign = this.campaign();
    if (!campaign) return;
    const { subject, preheader, content: { image_url: _image, ...content } } = campaign;
    this.dialog.open(PreviewDialogComponent, { width: '760px', maxWidth: '95vw', autoFocus: false, data: { subject, preheader, content } });
  }

  private apply(campaign: CampaignDetail): void {
    const before = this.campaign();
    if (campaign.status === 'draft') {
      this.changed.emit(campaign);
      return;
    }
    this.campaign.set(campaign);
    if (JSON.stringify(before?.counts) !== JSON.stringify(campaign.counts)) this.load();
  }

  private firstPage(): void {
    this.page.set(1);
    this.load();
  }

  private showError(error: unknown, fallback: string): void {
    this.toast.error(resolveHttpErrorMessage(error, fallback));
  }
}
