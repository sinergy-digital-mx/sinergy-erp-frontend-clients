import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import type { CampaignDetail } from '../../models/bulk-email.model';
import { BulkEmailService } from '../../services/bulk-email.service';
import { CampaignEditorComponent } from '../campaign-editor/campaign-editor.component';
import { CampaignResultsComponent } from '../campaign-results/campaign-results.component';

/** Una campaña: borrador en el editor; enviada o programada, sus resultados. */
@Component({
  selector: 'app-campaign-page',
  imports: [CampaignEditorComponent, CampaignResultsComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (campaign(); as campaign) {
      @if (campaign.status === 'draft') {
        <app-campaign-editor [campaign]="campaign" (launched)="this.campaign.set($event)" />
      } @else {
        <app-campaign-results [initial]="campaign" (changed)="this.campaign.set($event)" />
      }
    } @else if (failed()) {
      <div class="state">
        <p>No se encontró la campaña.</p>
        <a class="lp-btn" routerLink="/marketing">Volver a Correos masivos</a>
      </div>
    } @else {
      <div class="state" aria-busy="true"><p>Cargando…</p></div>
    }
  `,
  styles: `
    :host { display: block; min-width: 0; }
    @media (min-width: 1280px) {
      :host > :first-child:not(.state) { display: flex; flex: 1 1 auto; flex-direction: column; min-height: 0; }
    }
    .state { display: grid; place-items: center; align-content: center; gap: 0.75rem; min-height: 260px; color: #64748b; font-size: 0.9rem; }
    p { margin: 0; }
  `,
})
export class CampaignPageComponent {
  private readonly api = inject(BulkEmailService);
  readonly campaign = signal<CampaignDetail | null>(null);
  readonly failed = signal(false);

  constructor() {
    inject(ActivatedRoute)
      .paramMap.pipe(
        switchMap((params) => {
          this.campaign.set(null);
          this.failed.set(false);
          return this.api.campaign(params.get('id')!).pipe(catchError(() => of(null)));
        }),
        takeUntilDestroyed(),
      )
      .subscribe((campaign) => {
        this.campaign.set(campaign);
        this.failed.set(!campaign);
      });
  }
}
