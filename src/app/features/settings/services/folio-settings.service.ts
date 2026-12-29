import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface FolioSettings {
  per_company: boolean;
  companies: Array<{ id: string; name: string; code: string; example: string }>;
}

@Injectable({ providedIn: 'root' })
export class FolioSettingsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.api}/tenant/folio-settings`;

  get(): Observable<FolioSettings> {
    return this.http.get<FolioSettings>(this.url);
  }

  update(perCompany: boolean): Observable<FolioSettings> {
    return this.http.put<FolioSettings>(this.url, { per_company: perCompany });
  }
}
