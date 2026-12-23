import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import {
  ApproveStopPayload,
  DeliveryShipment,
  DriverNotice,
  DriverShipmentSummary,
  ReportDeliveryPayload,
  UnitReturnListResponse,
  UnitReturnListStatus,
  UnitReturnStats,
} from '../models/delivery.model';

function unwrap<T>(response: any): T {
  return (response?.data !== undefined && !Array.isArray(response) && !('total' in (response ?? {}))
    ? response.data
    : response) as T;
}

function cleanParams(params: Record<string, unknown>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') out[key] = value as string | number;
  }
  return out;
}

/** API del Portal del chofer y de Retorno de unidad. */
@Injectable({ providedIn: 'root' })
export class DeliveryService {
  private readonly http = inject(HttpClient);
  private readonly driverUrl = `${environment.api}/tenant/driver-portal`;
  private readonly returnsUrl = `${environment.api}/tenant/unit-returns`;

  // ---- Portal del chofer ----
  /** Activos; con fecha, los de ese día (también cerrados). */
  getMyShipments(date?: string): Observable<DriverShipmentSummary[]> {
    return this.http
      .get<any>(`${this.driverUrl}/shipments`, { params: date ? { date } : {} })
      .pipe(map((res) => (Array.isArray(res) ? res : res?.data ?? []) as DriverShipmentSummary[]));
  }

  getMyShipment(id: string): Observable<DeliveryShipment> {
    return this.http.get<any>(`${this.driverUrl}/shipments/${id}`).pipe(map((res) => unwrap<DeliveryShipment>(res)));
  }

  startStop(shippingId: string, stopId: string): Observable<DeliveryShipment> {
    return this.http
      .post<any>(`${this.driverUrl}/shipments/${shippingId}/stops/${stopId}/start`, {})
      .pipe(map((res) => unwrap<DeliveryShipment>(res)));
  }

  /** Dejar para después una entrega iniciada. */
  cancelStart(shippingId: string, stopId: string): Observable<DeliveryShipment> {
    return this.http
      .post<any>(`${this.driverUrl}/shipments/${shippingId}/stops/${stopId}/cancel-start`, {})
      .pipe(map((res) => unwrap<DeliveryShipment>(res)));
  }

  getNotices(): Observable<DriverNotice[]> {
    return this.http
      .get<any>(`${this.driverUrl}/notices`)
      .pipe(map((res) => (Array.isArray(res) ? res : res?.data ?? []) as DriverNotice[]));
  }

  acknowledgeNotice(id: string): Observable<unknown> {
    return this.http.post(`${this.driverUrl}/notices/${id}/ack`, {});
  }

  reportStop(
    shippingId: string,
    stopId: string,
    payload: ReportDeliveryPayload,
    photo: Blob | null,
    signature: Blob | null,
  ): Observable<DeliveryShipment> {
    const form = new FormData();
    form.append('payload', JSON.stringify(payload));
    if (photo) form.append('photo', photo, photo instanceof File ? photo.name : 'foto.jpg');
    if (signature) form.append('signature', signature, 'firma.png');
    return this.http
      .post<any>(`${this.driverUrl}/shipments/${shippingId}/stops/${stopId}/report`, form)
      .pipe(map((res) => unwrap<DeliveryShipment>(res)));
  }

  // ---- Retorno de unidad ----
  listReturns(params: {
    status?: UnitReturnListStatus;
    billing_branch_id?: string;
    driver_id?: string;
    date_from?: string;
    date_to?: string;
    page?: number;
    limit?: number;
  }): Observable<UnitReturnListResponse> {
    return this.http
      .get<any>(this.returnsUrl, { params: cleanParams(params) })
      .pipe(map((res) => (res?.data && 'total' in res ? res : res?.data ?? res) as UnitReturnListResponse));
  }

  getReturnStats(billingBranchId?: string): Observable<UnitReturnStats> {
    return this.http
      .get<any>(`${this.returnsUrl}/stats`, { params: cleanParams({ billing_branch_id: billingBranchId }) })
      .pipe(map((res) => unwrap<UnitReturnStats>(res)));
  }

  getReturn(id: string): Observable<DeliveryShipment> {
    return this.http.get<any>(`${this.returnsUrl}/${id}`).pipe(map((res) => unwrap<DeliveryShipment>(res)));
  }

  /** La unidad llegó: empieza la recepción. */
  startReturn(shippingId: string): Observable<DeliveryShipment> {
    return this.http
      .post<any>(`${this.returnsUrl}/${shippingId}/start`, {})
      .pipe(map((res) => unwrap<DeliveryShipment>(res)));
  }

  approveStop(shippingId: string, stopId: string, payload: ApproveStopPayload): Observable<DeliveryShipment> {
    return this.http
      .post<any>(`${this.returnsUrl}/${shippingId}/stops/${stopId}/approve`, payload)
      .pipe(map((res) => unwrap<DeliveryShipment>(res)));
  }

  reopenStop(shippingId: string, stopId: string): Observable<DeliveryShipment> {
    return this.http
      .post<any>(`${this.returnsUrl}/${shippingId}/stops/${stopId}/reopen`, {})
      .pipe(map((res) => unwrap<DeliveryShipment>(res)));
  }

  closeReturn(shippingId: string, notes: string | null): Observable<DeliveryShipment> {
    return this.http
      .post<any>(`${this.returnsUrl}/${shippingId}/close`, { notes })
      .pipe(map((res) => unwrap<DeliveryShipment>(res)));
  }
}
