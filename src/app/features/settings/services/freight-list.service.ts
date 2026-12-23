import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { FreightList, SaveFreightList } from '../models/freight-list.model';

@Injectable({ providedIn: 'root' })
export class FreightListService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.api}/tenant/freight-lists`;

  findAll(): Observable<FreightList[]> {
    return this.http.get<FreightList[]>(this.url);
  }

  save(id: string | null, data: SaveFreightList): Observable<FreightList> {
    return id ? this.http.patch<FreightList>(`${this.url}/${id}`, data) : this.http.post<FreightList>(this.url, data);
  }

  remove(id: string): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`);
  }

  /** Activa la lista en los productos; null les quita el flete. */
  assign(productIds: string[], freightListId: string | null): Observable<unknown> {
    return this.http.patch(`${this.url}/assign`, { product_ids: productIds, freight_list_id: freightListId });
  }
}
