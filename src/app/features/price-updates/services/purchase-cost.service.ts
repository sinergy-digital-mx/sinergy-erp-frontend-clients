import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PurchaseCostFilter, PurchaseCostLog, PurchaseCostRow, PurchaseCostSheet } from '../models/purchase-cost.model';

@Injectable({ providedIn: 'root' })
export class PurchaseCostService {
  private readonly api = `${environment.api}/tenant/price-updates/costs`;

  constructor(private readonly http: HttpClient) {}

  list(query: { page: number; limit: number; search: string; filter: PurchaseCostFilter }): Observable<PurchaseCostSheet> {
    let params = new HttpParams().set('page', query.page).set('limit', query.limit).set('filter', query.filter);
    if (query.search.trim()) params = params.set('search', query.search.trim());
    return this.http.get<PurchaseCostSheet>(this.api, { params });
  }

  save(productId: string, body: { cost: number; note?: string | null }): Observable<PurchaseCostRow> {
    return this.http.put<PurchaseCostRow>(`${this.api}/${productId}`, body);
  }

  history(productId: string): Observable<PurchaseCostLog[]> {
    return this.http.get<PurchaseCostLog[]>(`${this.api}/${productId}/history`);
  }
}
