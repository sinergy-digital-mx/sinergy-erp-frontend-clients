import { Injectable } from '@angular/core';
import { ReportDeliveryPayload } from '../models/delivery.model';

/** Reporte guardado en el teléfono porque no había señal. */
export interface OutboxReport {
  /** Una sola versión por entrega: si la corrige, reemplaza a la anterior. */
  stopId: string;
  userId: string;
  shippingId: string;
  folio: string;
  payload: ReportDeliveryPayload;
  photo: Blob | null;
  signature: Blob | null;
  savedAt: number;
  /** El servidor lo rechazó (p. ej. Logística quitó la orden): se le explica al chofer. */
  error?: string;
}

const DB_NAME = 'driver-deliveries';
const STORE = 'reports';

/** Reportes por enviar, en IndexedDB para que sobrevivan si se cierra la app. */
@Injectable({ providedIn: 'root' })
export class DeliveryOutboxService {
  private db: Promise<IDBDatabase> | null = null;

  async list(userId: string): Promise<OutboxReport[]> {
    const rows = await this.run<OutboxReport[]>('readonly', (store) => store.getAll());
    return rows.filter((row) => row.userId === userId).sort((a, b) => a.savedAt - b.savedAt);
  }

  async save(report: OutboxReport): Promise<void> {
    await this.run('readwrite', (store) => store.put(report));
  }

  async remove(stopId: string): Promise<void> {
    await this.run('readwrite', (store) => store.delete(stopId));
  }

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'stopId' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        this.db = null;
        reject(request.error);
      };
    });
    return this.db;
  }

  private async run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<any>): Promise<T> {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result as T);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
}
