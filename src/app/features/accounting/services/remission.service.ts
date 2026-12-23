import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  InvoiceRemissionsPayload,
  InvoiceRemissionsResult,
  PayRemissionsPayload,
  PayRemissionsResult,
  RemissionCustomer,
  RemissionDetail,
} from '../models/remission.model';

@Injectable({ providedIn: 'root' })
export class RemissionService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.api}/tenant/remissions`;

  customers(search: string): Observable<RemissionCustomer[]> {
    const params = search ? new HttpParams().set('search', search) : undefined;
    return this.http
      .get<{ customers: RemissionCustomer[] }>(`${this.api}/customers`, { params })
      .pipe(map((res) => res.customers));
  }

  orders(customerId: number): Observable<RemissionDetail> {
    return this.http.get<RemissionDetail>(`${this.api}/customers/${customerId}`);
  }

  invoice(payload: InvoiceRemissionsPayload): Observable<InvoiceRemissionsResult> {
    return this.http.post<InvoiceRemissionsResult>(`${this.api}/invoice`, payload);
  }

  pay(payload: PayRemissionsPayload): Observable<PayRemissionsResult> {
    return this.http.post<PayRemissionsResult>(`${this.api}/payment`, payload);
  }
}
