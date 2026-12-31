import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type {
  AudienceOptions,
  AudienceSummary,
  CampaignAudience,
  CampaignDetail,
  CampaignInput,
  CampaignRecipient,
  CampaignsPage,
  DesignAnswer,
  DesignTurn,
  EmailSettings,
  EmailSettingsInput,
  ListQuery,
  Page,
  RenderedEmail,
  Suppression,
  UploadedImage,
} from '../models/bulk-email.model';

export type CampaignAction = 'pause' | 'resume' | 'cancel';

@Injectable({ providedIn: 'root' })
export class BulkEmailService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.api}/tenant/bulk-emails`;

  campaigns(query: ListQuery): Observable<CampaignsPage> {
    return this.http.get<CampaignsPage>(`${this.api}/campaigns`, { params: this.params(query) });
  }

  campaign(id: string): Observable<CampaignDetail> {
    return this.http.get<CampaignDetail>(`${this.api}/campaigns/${id}`);
  }

  save(input: CampaignInput, id: string | null): Observable<CampaignDetail> {
    return id
      ? this.http.put<CampaignDetail>(`${this.api}/campaigns/${id}`, input)
      : this.http.post<CampaignDetail>(`${this.api}/campaigns`, input);
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/campaigns/${id}`);
  }

  duplicate(id: string): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${this.api}/campaigns/${id}/duplicate`, {});
  }

  sendTest(id: string, email: string): Observable<{ email: string }> {
    return this.http.post<{ email: string }>(`${this.api}/campaigns/${id}/test`, { email });
  }

  launch(id: string, expected: number, scheduledAt: string | null): Observable<CampaignDetail> {
    return this.http.post<CampaignDetail>(`${this.api}/campaigns/${id}/launch`, { expected, consent: true, scheduled_at: scheduledAt });
  }

  act(id: string, action: CampaignAction): Observable<unknown> {
    return this.http.post(`${this.api}/campaigns/${id}/${action}`, {});
  }

  recipients(id: string, query: ListQuery): Observable<Page<CampaignRecipient>> {
    return this.http.get<Page<CampaignRecipient>>(`${this.api}/campaigns/${id}/recipients`, { params: this.params(query) });
  }

  audience(): Observable<AudienceOptions> {
    return this.http.get<AudienceOptions>(`${this.api}/audience`);
  }

  countAudience(audience: CampaignAudience): Observable<AudienceSummary> {
    return this.http.post<AudienceSummary>(`${this.api}/audience/count`, audience);
  }

  preview(input: Pick<CampaignInput, 'subject' | 'preheader' | 'content'>): Observable<RenderedEmail> {
    return this.http.post<RenderedEmail>(`${this.api}/preview`, input);
  }

  /** Le pide a la IA el diseño o un cambio. No guarda nada. */
  design(turn: DesignTurn): Observable<DesignAnswer> {
    return this.http.post<DesignAnswer>(`${this.api}/design/turn`, turn);
  }

  uploadImage(file: File): Observable<UploadedImage> {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<UploadedImage>(`${this.api}/images`, body);
  }

  settings(): Observable<EmailSettings> {
    return this.http.get<EmailSettings>(`${this.api}/settings`);
  }

  saveSettings(input: EmailSettingsInput): Observable<EmailSettings> {
    return this.http.put<EmailSettings>(`${this.api}/settings`, input);
  }

  enableTracking(secret?: string): Observable<EmailSettings> {
    return this.http.post<EmailSettings>(`${this.api}/settings/tracking`, secret ? { secret } : {});
  }

  disableTracking(): Observable<EmailSettings> {
    return this.http.delete<EmailSettings>(`${this.api}/settings/tracking`);
  }

  suppressions(query: ListQuery): Observable<Page<Suppression>> {
    return this.http.get<Page<Suppression>>(`${this.api}/suppressions`, { params: this.params(query) });
  }

  addSuppressions(emails: string[]): Observable<{ added: number }> {
    return this.http.post<{ added: number }>(`${this.api}/suppressions`, { emails });
  }

  removeSuppression(id: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/suppressions/${id}`);
  }

  private params({ page, limit, search, status }: ListQuery): Record<string, string | number> {
    return { page, limit, ...(search ? { search } : {}), ...(status ? { status } : {}) };
  }
}
