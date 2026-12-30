import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ProductHistory,
  SheetFilter,
  VersionDetail,
  VersionListResponse,
  VersionProductOption,
  VersionRow,
  VersionSheet,
  ProductPriceChanges,
} from '../models/price-list-version.model';

@Injectable({ providedIn: 'root' })
export class PriceListVersionService {
  private readonly api = `${environment.api}/tenant/price-updates/versions`;

  constructor(private readonly http: HttpClient) {}

  list(): Observable<VersionListResponse> {
    return this.http.get<VersionListResponse>(this.api);
  }

  create(body: {
    name?: string;
    valid_from?: string;
    valid_from_time?: string | null;
    valid_to?: string;
    editable_list_ids: string[];
    notes?: string;
  }): Observable<VersionDetail> {
    return this.http.post<VersionDetail>(this.api, body);
  }

  detail(id: string): Observable<VersionDetail> {
    return this.http.get<VersionDetail>(`${this.api}/${id}`);
  }

  update(
    id: string,
    body: {
      name?: string;
      valid_from?: string | null;
      valid_from_time?: string | null;
      valid_to?: string | null;
      notes?: string | null;
    },
  ): Observable<VersionDetail> {
    return this.http.patch<VersionDetail>(`${this.api}/${id}`, body);
  }

  discard(id: string): Observable<{ deleted: true }> {
    return this.http.delete<{ deleted: true }>(`${this.api}/${id}`);
  }

  sheet(
    id: string,
    query: { page: number; limit: number; search: string; filter: SheetFilter },
  ): Observable<VersionSheet> {
    let params = new HttpParams().set('page', query.page).set('limit', query.limit);
    if (query.search.trim()) params = params.set('search', query.search.trim());
    if (query.filter !== 'all') params = params.set('filter', query.filter);
    return this.http.get<VersionSheet>(`${this.api}/${id}/sheet`, { params });
  }

  updateRow(
    id: string,
    productId: string,
    body: ProductPriceChanges,
  ): Observable<VersionRow> {
    return this.http.patch<VersionRow>(`${this.api}/${id}/products/${productId}`, body);
  }

  /** Agrega al borrador una lista existente o crea una nueva. */
  addList(
    id: string,
    body: { price_list_id?: string; name?: string; margin_percent?: number | null },
  ): Observable<VersionDetail> {
    return this.http.post<VersionDetail>(`${this.api}/${id}/lists`, body);
  }

  /** Quita del borrador una lista y los productos que solo estaban por ella. */
  removeList(id: string, listId: string): Observable<VersionDetail> {
    return this.http.delete<VersionDetail>(`${this.api}/${id}/lists/${listId}`);
  }

  /** Productos activos que no están en el borrador. */
  productOptions(id: string, search: string): Observable<VersionProductOption[]> {
    return this.http.get<VersionProductOption[]>(`${this.api}/${id}/product-options`, { params: { search } });
  }

  addProduct(id: string, productId: string): Observable<VersionRow> {
    return this.http.post<VersionRow>(`${this.api}/${id}/products`, { product_id: productId });
  }

  /** Nombre y margen de una lista (se guardan en la lista de precios). */
  updateList(id: string, listId: string, body: { name?: string; margin_percent?: number | null }): Observable<VersionDetail> {
    return this.http.patch<VersionDetail>(`${this.api}/${id}/lists/${listId}`, body);
  }

  applyMargins(id: string, listIds: string[]): Observable<{ detail: VersionDetail; updated: number }> {
    return this.http.post<{ detail: VersionDetail; updated: number }>(`${this.api}/${id}/apply-margins`, {
      list_ids: listIds,
    });
  }

  refresh(id: string): Observable<{ detail: VersionDetail; added_products: number; added_prices: number }> {
    return this.http.post<{ detail: VersionDetail; added_products: number; added_prices: number }>(
      `${this.api}/${id}/refresh`,
      {},
    );
  }

  /** Trae al borrador el último costo de compra de un producto. */
  pullCost(id: string, productId: string): Observable<VersionRow> {
    return this.http.post<VersionRow>(`${this.api}/${id}/products/${productId}/pull-cost`, {});
  }

  /** Versiones del costo de compra de un producto y sus precios en las listas publicadas. */
  productHistory(id: string, productId: string): Observable<ProductHistory> {
    return this.http.get<ProductHistory>(`${this.api}/${id}/products/${productId}/history`);
  }

  /** Publica ya o, con fecha y hora futuras, deja el borrador programado. */
  publish(
    id: string,
    body: { valid_from: string; valid_from_time: string | null; valid_to: string | null },
  ): Observable<VersionDetail> {
    return this.http.post<VersionDetail>(`${this.api}/${id}/publish`, body);
  }

  /** Vuelve a ser un borrador que se puede cambiar. */
  unschedule(id: string): Observable<VersionDetail> {
    return this.http.delete<VersionDetail>(`${this.api}/${id}/schedule`);
  }

  export(id: string, listId: string, format: 'pdf' | 'xlsx'): Observable<HttpResponse<Blob>> {
    const params = new HttpParams().set('list_id', listId).set('format', format);
    return this.http.get(`${this.api}/${id}/export`, {
      params,
      responseType: 'blob',
      observe: 'response',
    });
  }
}
