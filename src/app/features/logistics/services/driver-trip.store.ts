import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, fromEvent, interval, merge } from 'rxjs';
import { debounceTime, filter } from 'rxjs/operators';
import { AuthService } from '../../../core/services/auth.service';
import { RealtimeService } from '../../../core/services/realtime.service';
import {
  DRIVER_NOTICE_EVENT,
  DeliveryShipment,
  DriverNotice,
  DriverShipmentSummary,
  ReportDeliveryPayload,
  SHIPPING_DELIVERY_EVENT,
  ShippingDeliveryEvent,
} from '../models/delivery.model';
import { DeliveryOutboxService, OutboxReport } from './delivery-outbox.service';
import { DeliveryService } from './delivery.service';

const REFRESH_MS = 60_000;

export function errorMessage(err: unknown, fallback: string): string {
  const message = (err as HttpErrorResponse)?.error?.message;
  return Array.isArray(message) ? message.join('. ') : message || fallback;
}

/** Día local del teléfono, YYYY-MM-DD. */
export function localDay(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Con qué día abrir: el viaje en ruta, el siguiente por salir o el último pendiente. */
function nextTripDay(active: DriverShipmentSummary[]): string {
  const today = localDay();
  const pick =
    active.find((t) => t.status === 'En Ruta') ?? active.find((t) => t.shipping_date.slice(0, 10) >= today) ?? active.at(-1);
  return pick?.shipping_date.slice(0, 10) ?? today;
}

/** Sin señal, o el servidor no contestó: vale la pena reintentar solo. */
function isTemporary(err: unknown): boolean {
  const status = (err as HttpErrorResponse)?.status ?? 0;
  return status === 0 || status === 401 || status === 408 || status === 429 || status >= 500;
}

/**
 * Viaje del chofer compartido por la lista y la pantalla de la orden: datos, avisos de Logística
 * y reportes guardados sin señal (se envían solos al volver).
 */
@Injectable({ providedIn: 'root' })
export class DriverTripStore {
  private readonly api = inject(DeliveryService);
  private readonly auth = inject(AuthService);
  private readonly realtime = inject(RealtimeService);
  private readonly outbox = inject(DeliveryOutboxService);

  /** Viajes activos de cualquier día. */
  readonly trips = signal<DriverShipmentSummary[]>([]);
  /** Día en pantalla (YYYY-MM-DD) y sus viajes. */
  readonly day = signal<string | null>(null);
  readonly dayTrips = signal<DriverShipmentSummary[]>([]);
  readonly trip = signal<DeliveryShipment | null>(null);
  readonly loading = signal(false);
  /** Ya contestó al menos una vez (para no decir «no tienes viajes» antes de tiempo). */
  readonly loaded = signal(false);
  readonly error = signal<string | null>(null);
  readonly notices = signal<DriverNotice[]>([]);
  readonly queue = signal<OutboxReport[]>([]);
  readonly queuedByStop = computed(() => new Map(this.queue().map((item) => [item.stopId, item])));

  private flushing = false;
  private request = 0;
  private ownerId: string | null = null;

  private get userId(): string {
    return this.auth.user_info?.sub ?? '';
  }

  /** Mantiene el viaje al día mientras la pantalla está abierta. */
  watch(destroyRef: DestroyRef): void {
    if (this.ownerId !== this.userId) {
      // Otro chofer entró en el mismo teléfono: no debe ver el viaje del anterior.
      this.ownerId = this.userId;
      this.trips.set([]);
      this.dayTrips.set([]);
      this.day.set(null);
      this.trip.set(null);
      this.notices.set([]);
      this.queue.set([]);
      this.loaded.set(false);
    }
    const mine = this.realtime
      .on<{ driver_id: string }>(DRIVER_NOTICE_EVENT)
      .pipe(filter((event) => event?.driver_id === this.userId));
    const changed = this.realtime
      .on<ShippingDeliveryEvent>(SHIPPING_DELIVERY_EVENT)
      .pipe(filter((e) => e?.source !== 'driver' && this.trips().some((t) => t.id === e?.shipping_id)));
    const visible = fromEvent(document, 'visibilitychange').pipe(filter(() => !document.hidden));
    const timer = interval(REFRESH_MS).pipe(filter(() => !document.hidden));
    merge(mine, changed, visible, timer, fromEvent(window, 'online'))
      .pipe(debounceTime(300), takeUntilDestroyed(destroyRef))
      .subscribe(() => void this.refresh());
  }

  /**
   * Envía lo pendiente y vuelve a leer. Con `day` cambia de día; con `tripId` abre ese viaje;
   * sin nada, conserva lo que está en pantalla.
   */
  async refresh(target: { tripId?: string; day?: string } = {}): Promise<void> {
    const request = ++this.request;
    this.loading.set(true);
    await this.flush();
    try {
      const [active, notices] = await Promise.all([
        firstValueFrom(this.api.getMyShipments()),
        // Los avisos no deben impedir ver el viaje.
        firstValueFrom(this.api.getNotices()).catch(() => this.notices()),
      ]);
      const wanted = target.day ? null : target.tripId ?? this.trip()?.id;
      let trip = wanted ? await this.readTrip(wanted) : null;
      const day =
        target.day ??
        trip?.shipping_date.slice(0, 10) ??
        (target.tripId ? null : this.day()) ??
        nextTripDay(active);
      const dayTrips = await firstValueFrom(this.api.getMyShipments(day));
      if (!trip && !target.tripId) {
        const pick = dayTrips.find((t) => t.status === 'En Ruta') ?? dayTrips[0];
        trip = pick ? await this.readTrip(pick.id) : null;
      }
      if (request !== this.request) return;
      const fresh = notices.some((n) => !this.notices().some((old) => old.id === n.id));
      if (fresh && this.loaded()) navigator.vibrate?.([200, 100, 200]);
      this.trips.set(active);
      this.dayTrips.set(dayTrips);
      this.day.set(day);
      this.notices.set(notices);
      this.trip.set(trip);
      this.error.set(null);
      this.loaded.set(true);
    } catch (err) {
      if (request !== this.request) return;
      this.error.set(
        isTemporary(err) ? 'Sin conexión. Se actualiza solo al volver la señal.' : errorMessage(err, 'No se pudo cargar tu viaje'),
      );
    } finally {
      if (request === this.request) this.loading.set(false);
    }
  }

  /** `null` si ya no es del chofer (se lo pasaron a otro). */
  private async readTrip(id: string): Promise<DeliveryShipment | null> {
    try {
      return await firstValueFrom(this.api.getMyShipment(id));
    } catch (err) {
      const status = (err as HttpErrorResponse)?.status;
      if (status === 403 || status === 404) return null;
      throw err;
    }
  }

  async acknowledge(id: string): Promise<void> {
    await firstValueFrom(this.api.acknowledgeNotice(id));
    this.notices.update((list) => list.filter((n) => n.id !== id));
  }

  /** Sin señal deja entregar igual: el reporte guarda la hora al llegar. */
  async start(shippingId: string, stopId: string): Promise<void> {
    try {
      this.apply(await firstValueFrom(this.api.startStop(shippingId, stopId)));
    } catch (err) {
      if ((err as HttpErrorResponse)?.status !== 0) throw err;
    }
  }

  async postpone(shippingId: string, stopId: string): Promise<void> {
    this.apply(await firstValueFrom(this.api.cancelStart(shippingId, stopId)));
  }

  /** Envía el reporte. `queued` = se quedó en el teléfono por falta de señal. */
  async report(
    input: Pick<OutboxReport, 'shippingId' | 'stopId' | 'folio' | 'photo' | 'signature'> & {
      payload: ReportDeliveryPayload;
    },
  ): Promise<'sent' | 'queued'> {
    try {
      this.apply(
        await firstValueFrom(
          this.api.reportStop(input.shippingId, input.stopId, input.payload, input.photo, input.signature),
        ),
      );
      await this.outbox.remove(input.stopId).catch(() => undefined);
      await this.loadQueue();
      return 'sent';
    } catch (err) {
      if (!isTemporary(err)) throw err;
      await this.outbox.save({ ...input, userId: this.userId, savedAt: Date.now() });
      await this.loadQueue();
      return 'queued';
    }
  }

  async discardQueued(stopId: string): Promise<void> {
    await this.outbox.remove(stopId);
    await this.loadQueue();
  }

  private async loadQueue(): Promise<void> {
    this.queue.set(await this.outbox.list(this.userId).catch(() => []));
  }

  private async flush(): Promise<void> {
    if (this.flushing) return;
    this.flushing = true;
    try {
      await this.loadQueue();
      for (const item of this.queue()) {
        if (item.error) continue;
        try {
          await firstValueFrom(
            this.api.reportStop(item.shippingId, item.stopId, item.payload, item.photo, item.signature),
          );
          await this.outbox.remove(item.stopId);
        } catch (err) {
          if (isTemporary(err)) break;
          await this.outbox.save({ ...item, error: errorMessage(err, 'No se pudo enviar') });
        }
      }
      await this.loadQueue();
    } catch {
      // Sin IndexedDB (modo privado): se trabaja solo en línea.
    } finally {
      this.flushing = false;
    }
  }

  private apply(trip: DeliveryShipment): void {
    // Descarta una lectura que venía en camino con datos anteriores.
    this.request += 1;
    this.loading.set(false);
    this.trip.set(trip);
    const merge = (list: DriverShipmentSummary[]) =>
      list.map((t) => (t.id === trip.id ? { ...t, status: trip.status, progress: trip.progress } : t));
    this.trips.update(merge);
    this.dayTrips.update(merge);
  }
}
