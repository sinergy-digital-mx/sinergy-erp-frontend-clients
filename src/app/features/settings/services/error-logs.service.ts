import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ErrorLogPage, ErrorLogQuery, ErrorLogStats } from '../models/error-log.model';

/** Errores del servidor de la organización de la sesión (el servidor nunca devuelve los de otra). */
@Injectable({ providedIn: 'root' })
export class ErrorLogsService {
  private readonly api = `${environment.api}/tenant/error-logs`;

  constructor(private http: HttpClient) {}

  list(query: ErrorLogQuery): Observable<ErrorLogPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
    }
    return this.http.get<ErrorLogPage>(this.api, { params });
  }

  stats(): Observable<ErrorLogStats> {
    return this.http.get<ErrorLogStats>(`${this.api}/stats`);
  }
}
