import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { WarehouseRemovalResult, WarehouseRemovalSummary, Warehouse, CreateWarehouseDto, UpdateWarehouseDto, WarehouseListResponse, WarehouseQueryParams } from '../models/warehouse.model';

@Injectable({
  providedIn: 'root'
})
export class WarehouseService {
  private api = environment.api;

  constructor(private http: HttpClient) {}

  getWarehouses(params?: WarehouseQueryParams): Observable<WarehouseListResponse> {
    return this.http.get<WarehouseListResponse>(`${this.api}/tenant/warehouses`, { params: params as any });
  }

  getWarehouse(id: string): Observable<Warehouse> {
    return this.http.get<Warehouse | { data: Warehouse }>(`${this.api}/tenant/warehouses/${id}`).pipe(
      map((res) => (res && typeof res === 'object' && 'data' in res ? res.data : res) as Warehouse)
    );
  }

  createWarehouse(data: CreateWarehouseDto): Observable<Warehouse> {
    return this.http.post<Warehouse>(`${this.api}/tenant/warehouses`, data);
  }

  updateWarehouse(id: string, data: UpdateWarehouseDto): Observable<Warehouse> {
    return this.http.put<Warehouse>(`${this.api}/tenant/warehouses/${id}`, data);
  }

  /** Todo lo que tiene el almacén, a dónde se puede mover y qué impide quitarlo. */
  getRemovalSummary(id: string): Observable<WarehouseRemovalSummary> {
    return this.http.get<WarehouseRemovalSummary>(`${this.api}/tenant/warehouses/${id}/removal`);
  }

  /** Mueve todo a otro almacén (si hay algo) y deja este inactivo. */
  removeWarehouse(id: string, destinationId: string | null): Observable<WarehouseRemovalResult> {
    return this.http.post<WarehouseRemovalResult>(
      `${this.api}/tenant/warehouses/${id}/removal`,
      destinationId ? { destination_warehouse_id: destinationId } : {},
    );
  }

  deleteWarehouse(id: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/tenant/warehouses/${id}`);
  }
}
