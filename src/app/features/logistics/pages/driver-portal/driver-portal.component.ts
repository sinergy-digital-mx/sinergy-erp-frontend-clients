import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, LucideAngularModule, Navigation, Phone, X } from 'lucide-angular';
import { ToastService } from '../../../../core/services/toast.service';
import { ShippingMapComponent } from '../../components/shipping-map/shipping-map.component';
import {
  DELIVERY_STATUS_LABELS,
  DELIVERY_STATUS_TONES,
  DeliveryStop,
  DriverNotice,
  DriverShipmentSummary,
  progressParts,
} from '../../models/delivery.model';
import { ShippingOrigin, ShippingStop } from '../../models/shipping.model';
import { DriverTripStore, errorMessage, localDay } from '../../services/driver-trip.store';
import { isLoadedOrder, returningProducts, stopMapUrl } from '../../utils/delivery-lines.util';

const MAP_HIDDEN_KEY = 'driver-portal.map-hidden';
const dayFormat = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** «Miércoles 23 de diciembre». */
function dayLabel(day: string | null): string {
  if (!day) return 'Hoy';
  const text = dayFormat.format(new Date(`${day}T00:00:00Z`)).replace(',', '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Mis entregas (móvil): mapa con los puntos del viaje y sus órdenes. Cada orden se trabaja en su pantalla. */
@Component({
  selector: 'app-driver-portal',
  standalone: true,
  imports: [ShippingMapComponent, RouterLink, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './driver-portal.component.html',
  styleUrl: './driver-portal.component.scss',
})
export class DriverPortalComponent {
  readonly store = inject(DriverTripStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly statusLabels = DELIVERY_STATUS_LABELS;
  readonly dayLabel = dayLabel;
  readonly mapUrl = stopMapUrl;
  readonly icons = { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Navigation, Phone, X };
  readonly mapHidden = signal(localStorage.getItem(MAP_HIDDEN_KEY) === '1');

  readonly progress = computed(() => progressParts(this.store.trip()?.progress));
  readonly views = computed(() => {
    const queued = this.store.queuedByStop();
    const stops = this.store.trip()?.stops ?? [];
    const nextId = stops.find((s) => !s.approved_status && !s.delivery_status && !queued.has(s.id))?.id;
    return stops.map((stop) => {
      const pending = queued.get(stop.id);
      const status = stop.approved_status ?? pending?.payload.status ?? stop.delivery_status;
      return {
        stop,
        status,
        tone: status ? DELIVERY_STATUS_TONES[status] : 'neutral',
        next: stop.id === nextId,
        queued: pending,
        loaded: isLoadedOrder(stop.order_status) || !!status,
        products: stop.lines.length === 1 ? '1 producto' : `${stop.lines.length} productos`,
      };
    });
  });
  readonly finished = computed(() => this.views().length > 0 && this.views().every((v) => !!v.status));
  readonly returning = computed(() => returningProducts(this.store.trip()?.stops ?? []));

  // Comparar por contenido: la lectura de cada minuto no debe volver a pedir la ruta a Google.
  readonly mapStops = computed<ShippingStop[]>(
    () =>
      (this.store.trip()?.stops ?? []).map((stop) => ({
        sales_order_id: stop.sales_order_id,
        folio: stop.folio ?? undefined,
        stop_sequence: stop.stop_sequence,
        customer_name: stop.customer_name ?? undefined,
        address_summary: stop.address_summary ?? undefined,
        delivery_latitude: stop.latitude,
        delivery_longitude: stop.longitude,
        hasCoords: stop.latitude != null && stop.longitude != null,
      })),
    { equal: sameJson },
  );
  readonly mapOrigin = computed<ShippingOrigin | null>(
    () => {
      const trip = this.store.trip();
      if (!trip || trip.origin_latitude == null || trip.origin_longitude == null) return null;
      return {
        name: trip.origin_billing_branch_name ?? 'Salida',
        latitude: trip.origin_latitude,
        longitude: trip.origin_longitude,
      };
    },
    { equal: sameJson },
  );
  /** Verde reportada, rojo pendiente. */
  readonly pinColors = computed<Record<string, string>>(
    () => Object.fromEntries(this.views().map((v) => [v.stop.sales_order_id, v.status ? '#16a34a' : '#dc2626'])),
    { equal: sameJson },
  );

  constructor() {
    this.store.watch(inject(DestroyRef));
    void this.store.refresh();
  }

  progressOf(summary: DriverShipmentSummary): string {
    return progressParts(summary.progress).label;
  }

  /** Otro día con viaje, para no buscarlo a ciegas en un día vacío. */
  readonly otherTrip = computed(() => this.store.trips().find((t) => t.shipping_date.slice(0, 10) !== this.store.day()));

  goDay(day: string): void {
    if (day && day !== this.store.day()) void this.store.refresh({ day });
  }

  moveDay(delta: number): void {
    const date = new Date(`${this.store.day() ?? localDay()}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + delta);
    this.goDay(date.toISOString().slice(0, 10));
  }

  toggleMap(): void {
    this.mapHidden.update((hidden) => !hidden);
    localStorage.setItem(MAP_HIDDEN_KEY, this.mapHidden() ? '1' : '0');
  }

  openStop(stop: DeliveryStop): void {
    void this.router.navigate(['/driver-portal', this.store.trip()!.id, 'orders', stop.id]);
  }

  openBySalesOrder(salesOrderId: string): void {
    const stop = this.store.trip()?.stops.find((s) => s.sales_order_id === salesOrderId);
    if (stop) this.openStop(stop);
  }

  async acknowledge(notice: DriverNotice): Promise<void> {
    try {
      await this.store.acknowledge(notice.id);
    } catch (err) {
      this.toast.notify({ message: errorMessage(err, 'Sin conexión, intenta otra vez'), type: 'error' });
    }
  }
}
