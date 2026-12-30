import { HttpClient, HttpErrorResponse, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  FileFormat,
  FormatPreview,
  PriceListCard,
  PriceListFormat,
  PriceListLayout,
  Recipient,
  SendLog,
  SendResult,
} from '../models/price-list-file.model';

/** Envío de listas y su formato. Usa los precios en uso; no depende de borradores. */
@Injectable({ providedIn: 'root' })
export class PriceListFileService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.api}/tenant/price-updates/lists`;

  overview(): Observable<PriceListCard[]> {
    return this.http.get<PriceListCard[]>(this.api);
  }

  sends(): Observable<SendLog[]> {
    return this.http.get<SendLog[]>(`${this.api}/sends`);
  }

  export(listId: string, format: FileFormat): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.api}/${listId}/export`, { params: { format }, responseType: 'blob', observe: 'response' });
  }

  recipients(listId: string, search = ''): Observable<{ assigned: Recipient[]; results: Recipient[] }> {
    const params = search.trim() ? new HttpParams().set('search', search.trim()) : undefined;
    return this.http.get<{ assigned: Recipient[]; results: Recipient[] }>(`${this.api}/${listId}/recipients`, { params });
  }

  send(
    listId: string,
    body: {
      formats: FileFormat[];
      recipients: Array<{ customer_id?: string; email: string }>;
      subject?: string;
      message?: string;
    },
  ): Observable<SendResult> {
    return this.http.post<SendResult>(`${this.api}/${listId}/send`, body);
  }

  formats(listId: string): Observable<PriceListFormat[]> {
    return this.http.get<PriceListFormat[]>(`${this.api}/${listId}/formats`);
  }

  /** Un mensaje a la IA. No guarda nada. */
  formatTurn(
    listId: string,
    input: {
      message: string;
      history: Array<{ role: 'user' | 'assistant'; text: string }>;
      layout: PriceListLayout | null;
      customerId: string | null;
      files: Array<{ blob: Blob; name: string }>;
    },
  ): Observable<FormatPreview & { reply: string }> {
    const body = new FormData();
    body.append('message', input.message);
    body.append('history', JSON.stringify(input.history));
    if (input.layout) body.append('layout', JSON.stringify(input.layout));
    if (input.customerId) body.append('customer_id', input.customerId);
    for (const file of input.files) body.append('files', file.blob, file.name);
    return this.http
      .post<(FormatPreview & { reply: string }) | { failed: true; message: string }>(`${this.api}/${listId}/formats/turn`, body)
      .pipe(
        map((response) => {
          // Si la IA tardó, la respuesta ya había empezado y el error llega adentro.
          if ('failed' in response) throw new HttpErrorResponse({ status: 400, error: { message: response.message } });
          return response;
        }),
      );
  }

  formatPreview(listId: string, layout: PriceListLayout | null, customerId: string | null): Observable<FormatPreview> {
    return this.http.post<FormatPreview>(`${this.api}/${listId}/formats/preview`, {
      layout: layout ?? undefined,
      customer_id: customerId ?? undefined,
    });
  }

  /** Archivo de prueba con un formato que aún no se guarda. */
  formatRender(
    listId: string,
    layout: PriceListLayout,
    format: FileFormat,
    customerId: string | null,
  ): Observable<HttpResponse<Blob>> {
    return this.http.post(
      `${this.api}/${listId}/formats/render`,
      { layout, format, customer_id: customerId ?? undefined },
      { responseType: 'blob', observe: 'response' },
    );
  }

  saveFormat(
    listId: string,
    input: { layout: PriceListLayout; instructions: string; customerId: string | null; sample: { blob: Blob; name: string } | null },
  ): Observable<PriceListFormat[]> {
    const body = new FormData();
    body.append('layout', JSON.stringify(input.layout));
    body.append('instructions', input.instructions);
    if (input.customerId) body.append('customer_id', input.customerId);
    if (input.sample) body.append('sample', input.sample.blob, input.sample.name);
    return this.http.put<PriceListFormat[]>(`${this.api}/${listId}/formats`, body);
  }

  removeFormat(listId: string, customerId: string | null): Observable<PriceListFormat[]> {
    const params = customerId ? new HttpParams().set('customer_id', customerId) : undefined;
    return this.http.delete<PriceListFormat[]>(`${this.api}/${listId}/formats`, { params });
  }
}
