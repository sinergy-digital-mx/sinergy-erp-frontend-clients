import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/services/auth.service';
import { PosSettingsService } from './pos-settings.service';

/** Venta (orden) o anticipo (cotización): va uno de los dos. */
export interface CancellationTarget {
  sales_order_id?: string;
  quotation_id?: string;
}

export interface CancellationRequest {
  id: string;
  kind: 'sale' | 'advance';
  sales_order_id: string | null;
  quotation_id: string | null;
  folio: string | null;
  amount: number;
  reason: string | null;
  created_at: string;
  requested_by_name: string | null;
  customer_name: string | null;
  /** Ya se cobró: al autorizar hay que regresar el dinero. */
  collected: boolean;
}

export interface CancellationPolicy {
  approval_required: boolean;
  can_cancel: boolean;
  pending: CancellationRequest | null;
}

/**
 * Cancelaciones con autorización (regla de la organización, apagada por defecto).
 * Con la regla, quien no es gerente solicita y la solicitud llega a Caja › Cancelar.
 */
@Injectable({ providedIn: 'root' })
export class PosCancellationsService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly settings = inject(PosSettingsService);
  private readonly url = `${environment.api}/tenant/pos/cancellation-requests`;

  readonly approvalRequired = computed(() => this.settings.settings().cancel_needs_approval);
  /** Mismo permiso que revisa el servidor. */
  readonly canCancel = computed(() => !this.approvalRequired() || this.auth.hasPermission('sales_orders:delete'));
  /** Pendientes de la sucursal abierta en Caja. */
  readonly pending = signal<CancellationRequest[]>([]);

  loadRule(): Promise<unknown> {
    return this.settings.load();
  }

  loadPending(branchId?: string | null): Observable<CancellationRequest[]> {
    const params: Record<string, string> = branchId ? { billing_branch_id: branchId } : {};
    return this.http.get<{ requests: CancellationRequest[] }>(this.url, { params }).pipe(
      map((response) => response?.requests ?? []),
      tap((requests) => this.pending.set(requests)),
    );
  }

  policy(target: CancellationTarget): Observable<CancellationPolicy> {
    return this.http.get<CancellationPolicy>(`${this.url}/policy`, { params: { ...target } });
  }

  request(target: CancellationTarget, reason: string): Observable<CancellationRequest> {
    return this.http.post<CancellationRequest>(this.url, { ...target, reason: reason || undefined });
  }

  approve(id: string): Observable<unknown> {
    return this.http.post(`${this.url}/${id}/approve`, {});
  }

  reject(id: string): Observable<unknown> {
    return this.http.post(`${this.url}/${id}/reject`, {});
  }
}
