import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, from, of, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import {
  Vendor,
  VendorAccounts,
  CreateVendorDto,
  UpdateVendorDto,
  VendorListResponse,
  VendorQueryParams,
  VendorsExportFilters,
  CheckVendorDuplicatesDto,
  VendorDuplicatesResponse,
  DeleteVendorResult,
  VendorBankCover,
  VendorSatConstanciaPreview,
} from '../models/vendor.model';

@Injectable({
  providedIn: 'root'
})
export class VendorService {
  private api = environment.api;
  private http = inject(HttpClient);
  private router = inject(Router);

  getVendors(params?: VendorQueryParams): Observable<VendorListResponse> {
    let httpParams = new HttpParams();
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== '') {
          httpParams = httpParams.set(key, String(value));
        }
      }
    }
    return this.http.get<VendorListResponse>(`${this.api}/tenant/vendors`, { params: httpParams });
  }

  /**
   * Trae todos los proveedores activos. Con `basic` el API acepta 500 por página
   * y no compara parecidos; se pagina hasta agotar resultados.
   */
  getAllActiveVendors(): Observable<Vendor[]> {
    const pageSize = 500;
    const loadPage = (page: number, acc: Vendor[]): Observable<Vendor[]> =>
      this.getVendors({ status: 'active', page, limit: pageSize, basic: true }).pipe(
        switchMap((response) => {
          const rows = response?.data ?? [];
          const next = acc.concat(rows);
          const pageNum = Number(response?.page ?? page);
          const totalPages = Number(response?.totalPages ?? 0);
          const hasNext =
            response?.hasNext === true ||
            (typeof response?.total === 'number' && next.length < response.total) ||
            (totalPages > 0 && pageNum < totalPages) ||
            rows.length === pageSize;
          if (hasNext && rows.length > 0) {
            return loadPage(page + 1, next);
          }
          return of(next);
        })
      );
    return loadPage(1, []);
  }

  getVendor(id: string): Observable<Vendor> {
    return this.http.get<Vendor>(`${this.api}/tenant/vendors/${id}`);
  }

  getVendorAccounts(id: string): Observable<VendorAccounts> {
    return this.http.get<VendorAccounts>(`${this.api}/tenant/vendors/${id}/accounts`);
  }

  createVendor(data: CreateVendorDto): Observable<Vendor> {
    return this.http.post<Vendor>(`${this.api}/tenant/vendors`, data);
  }

  updateVendor(id: string, data: UpdateVendorDto): Observable<Vendor> {
    return this.http.put<Vendor>(`${this.api}/tenant/vendors/${id}`, data);
  }

  deleteVendor(id: string): Observable<DeleteVendorResult> {
    return this.http.delete<DeleteVendorResult>(`${this.api}/tenant/vendors/${id}`);
  }

  checkVendorDuplicates(payload: CheckVendorDuplicatesDto): Observable<VendorDuplicatesResponse> {
    return this.http.post<VendorDuplicatesResponse>(`${this.api}/tenant/vendors/duplicates`, payload);
  }

  /** Lee el PDF de la constancia del SAT. No guarda el proveedor. */
  readSatConstancia(file: File): Observable<VendorSatConstanciaPreview> {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<VendorSatConstanciaPreview>(
      `${this.api}/tenant/vendors/fiscal-constancia`,
      body,
    );
  }

  /** Lee la carátula del banco (PDF o foto). No guarda el proveedor ni el archivo. */
  readBankCover(file: File): Observable<VendorBankCover> {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<VendorBankCover>(`${this.api}/tenant/ai/bank-cover`, body);
  }

  exportVendorsExcel(
    filters: VendorsExportFilters = {}
  ): Observable<{ blob: Blob; filename: string }> {
    let params = new HttpParams();
    const entries: [keyof VendorsExportFilters, string | undefined][] = [
      ['search', filters.search],
      ['status', filters.status],
      ['vendor_type', filters.vendor_type],
      ['state', filters.state],
      ['country', filters.country],
    ];

    for (const [key, value] of entries) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }

    return this.http
      .get(`${this.api}/tenant/vendors/export/excel`, {
        params,
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response) => {
          const disposition = response.headers.get('content-disposition') ?? undefined;
          const filename =
            this.parseFilenameFromDisposition(disposition) ??
            `proveedores-${new Date().toISOString().slice(0, 10)}.xlsx`;

          return { blob: response.body as Blob, filename };
        }),
        catchError((error) => this.handleExportError(error))
      );
  }

  private parseFilenameFromDisposition(header?: string): string | null {
    if (!header) {
      return null;
    }
    const utfMatch = /filename\*=UTF-8''([^;]+)/i.exec(header);
    if (utfMatch?.[1]) {
      try {
        return decodeURIComponent(utfMatch[1].trim());
      } catch {
        return utfMatch[1].trim();
      }
    }
    const match = /filename="([^"]+)"/i.exec(header) ?? /filename=([^;]+)/i.exec(header);
    return match?.[1]?.trim().replace(/^["']|["']$/g, '') ?? null;
  }

  private handleExportError(error: HttpErrorResponse): Observable<never> {
    if (error.status === 403) {
      return throwError(() => new Error('No tienes permiso para exportar'));
    }
    if (error.status === 401) {
      this.router.navigate(['/login']);
      return throwError(() => new Error('Sesión expirada. Por favor, inicia sesión nuevamente.'));
    }

    if (error.error instanceof Blob && typeof error.error.text === 'function') {
      return from(error.error.text()).pipe(
        switchMap((text) => {
          let message = '';
          try {
            const json = JSON.parse(text) as { message?: string | string[] };
            if (Array.isArray(json.message)) {
              message = json.message.join(', ');
            } else if (typeof json.message === 'string') {
              message = json.message;
            }
          } catch {
            // El cuerpo no es JSON
          }

          return throwError(() => new Error(message || 'No se pudo generar el reporte'));
        })
      );
    }

    return throwError(() => new Error('No se pudo generar el reporte'));
  }
}
