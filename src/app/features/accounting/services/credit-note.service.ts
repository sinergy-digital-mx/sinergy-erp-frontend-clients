import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  CreateCreditNote,
  CreatedCreditNote,
  CreditableInvoice,
  CreditableInvoiceDetail,
  CreditNoteList,
  CreditNoteQuery,
  StampedCreditNote,
} from '../models/credit-note.model';

@Injectable({ providedIn: 'root' })
export class CreditNoteService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.api}/tenant/credit-notes`;
  /** Pendientes de timbrar o autorizar, para el número de la pestaña. */
  readonly pending = signal(0);

  list(query: CreditNoteQuery): Observable<CreditNoteList> {
    return this.http.get<CreditNoteList>(this.api, { params: toParams(query) });
  }

  loadPending(): void {
    this.http.get<{ to_stamp: number; to_approve: number }>(`${this.api}/pending`).subscribe({
      next: (result) => this.pending.set(result.to_stamp + result.to_approve),
      error: () => this.pending.set(0),
    });
  }

  invoices(query: CreditNoteQuery): Observable<CreditableInvoice[]> {
    return this.http.get<CreditableInvoice[]>(`${this.api}/invoices`, { params: toParams(query) });
  }

  invoice(id: string): Observable<CreditableInvoiceDetail> {
    return this.http.get<CreditableInvoiceDetail>(`${this.api}/invoices/${id}`);
  }

  create(body: CreateCreditNote): Observable<CreatedCreditNote[]> {
    return this.http.post<CreatedCreditNote[]>(this.api, body).pipe(tap(() => this.loadPending()));
  }

  stamp(id: string): Observable<StampedCreditNote> {
    return this.http.post<StampedCreditNote>(`${this.api}/${id}/stamp`, {}).pipe(tap(() => this.loadPending()));
  }

  resolve(id: string, approve: boolean, note?: string): Observable<void> {
    return this.http.post<void>(`${this.api}/${id}/resolve`, { approve, note }).pipe(tap(() => this.loadPending()));
  }

  discard(id: string): Observable<void> {
    return this.http.post<void>(`${this.api}/${id}/discard`, {}).pipe(tap(() => this.loadPending()));
  }
}

function toParams(query: object): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value != null && value !== '') params = params.set(key, String(value));
  }
  return params;
}
