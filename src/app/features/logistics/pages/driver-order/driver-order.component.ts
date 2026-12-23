import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/services/toast.service';
import {
  DeliveryReasonSheetComponent,
  ReasonSheetData,
  ReasonSheetResult,
} from '../../components/delivery-reason-sheet/delivery-reason-sheet.component';
import { SignaturePadComponent } from '../../components/signature-pad/signature-pad.component';
import {
  DELIVERY_REASON_SHORT,
  DELIVERY_STATUS_LABELS,
  DELIVERY_STATUS_TONES,
  DeliveryStop,
  StopDeliveryStatus,
} from '../../models/delivery.model';
import { DriverTripStore, errorMessage } from '../../services/driver-trip.store';
import {
  DeliveryLineDraft,
  draftLines,
  isLoadedOrder,
  lineStatus,
  orderStatus,
  returnedOf,
  stopMapUrl,
} from '../../utils/delivery-lines.util';
import { compressImage } from '../../utils/image-compress.util';

/** Producto por producto → evidencia. `view` = solo consulta. */
type Step = 'view' | 'products' | 'evidence';
const draftKey = (stopId: string) => `driver-order.${stopId}`;

/**
 * Una orden del viaje: el chofer ve sus productos, inicia la entrega, marca cada producto
 * (completo / parcial / no se entregó) y termina con foto y firma.
 */
@Component({
  selector: 'app-driver-order',
  standalone: true,
  imports: [DatePipe, RouterLink, SignaturePadComponent, DeliveryReasonSheetComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './driver-order.component.html',
  styleUrl: './driver-order.component.scss',
})
export class DriverOrderComponent {
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  readonly shippingId = computed(() => this.params().get('shippingId') ?? '');
  readonly stopId = computed(() => this.params().get('stopId') ?? '');

  readonly store = inject(DriverTripStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly signaturePad = viewChild(SignaturePadComponent);

  private readonly body = viewChild<ElementRef<HTMLElement>>('body');

  readonly statusLabels = DELIVERY_STATUS_LABELS;
  readonly statusTones = DELIVERY_STATUS_TONES;
  readonly reasonShort = DELIVERY_REASON_SHORT;
  readonly lineStatus = lineStatus;
  readonly returnedOf = returnedOf;
  readonly mapUrl = stopMapUrl;
  readonly options: { value: StopDeliveryStatus; label: string }[] = [
    { value: 'delivered', label: 'Completo' },
    { value: 'partial', label: 'Parcial' },
    { value: 'not_delivered', label: 'Nada' },
  ];

  readonly trip = computed(() => {
    const trip = this.store.trip();
    return trip?.id === this.shippingId() ? trip : null;
  });
  readonly stop = computed<DeliveryStop | null>(() => this.trip()?.stops.find((s) => s.id === this.stopId()) ?? null);
  /** Ya se leyó el viaje y la orden no está: Logística la movió. */
  readonly gone = computed(() => this.store.loaded() && !this.store.loading() && !this.stop() && !this.store.error());
  readonly goneMessage = computed(
    () => this.store.notices().find((n) => n.shipping_id === this.shippingId())?.message ?? null,
  );
  readonly queued = computed(() => this.store.queuedByStop().get(this.stopId()) ?? null);
  readonly status = computed(
    () => this.stop()?.approved_status ?? this.queued()?.payload.status ?? this.stop()?.delivery_status ?? null,
  );
  /** Por qué no se puede iniciar o corregir, dicho antes de que lo intente. */
  readonly blocked = computed(() => {
    const stop = this.stop();
    if (!stop) return null;
    if (this.trip()?.status === 'Completado') return 'Este viaje ya se cerró.';
    if (stop.approved_status) return 'La bodega ya aprobó esta entrega.';
    if (this.trip()?.return_started_at) return 'La unidad ya está en retorno. Cualquier cambio avísalo en la bodega.';
    if (!this.status() && !isLoadedOrder(stop.order_status)) return 'Todavía no está cargada en la unidad.';
    return null;
  });

  readonly step = signal<Step>('view');
  readonly lines = signal<DeliveryLineDraft[]>([]);
  readonly editing = signal<{ index: number | null; data: ReasonSheetData } | null>(null);
  readonly receiver = signal('');
  readonly notes = signal('');
  readonly photo = signal<Blob | null>(null);
  readonly photoPreview = signal<string | null>(null);
  readonly signed = computed(() => this.signaturePad()?.empty() === false);
  readonly busy = signal(false);

  readonly result = computed(() => orderStatus(this.lines()));
  readonly returnedLines = computed(() => this.lines().filter((line) => returnedOf(line) > 0));
  readonly hasEvidence = computed(
    () => !!this.photo() || this.signed() || !!this.stop()?.delivery_photo_url || !!this.stop()?.delivery_signature_url,
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    this.store.watch(destroyRef);
    destroyRef.onDestroy(() => this.clearPhoto());
    // Al llegar la orden: si ya la había iniciado y salió de la app, sigue donde se quedó.
    let openedId: string | null = null;
    effect(() => {
      const stop = this.stop();
      if (!stop || openedId === stop.id) return;
      openedId = stop.id;
      untracked(() => {
        const queued = this.queued();
        this.lines.set(queued ? this.linesFromQueue(stop) : this.savedLines(stop) ?? draftLines(stop));
        this.receiver.set(queued?.payload.receiver_name ?? stop.delivery_receiver_name ?? '');
        this.notes.set(queued?.payload.notes ?? stop.delivery_notes ?? '');
        this.step.set(stop.delivery_started_at && !this.status() && !this.blocked() ? 'products' : 'view');
      });
    });
    void this.store.refresh({ tripId: this.shippingId() });
  }

  // ---------- Pasos ----------
  async start(): Promise<void> {
    if (this.busy() || this.blocked()) return;
    this.busy.set(true);
    try {
      await this.store.start(this.shippingId(), this.stopId());
      this.goTo('products');
    } catch (err) {
      this.fail(err, 'No se pudo iniciar la entrega');
      void this.store.refresh({ tripId: this.shippingId() });
    } finally {
      this.busy.set(false);
    }
  }

  /** Dejarla para después (cliente ocupado, otra ruta): vuelve a quedar pendiente. */
  async postpone(): Promise<void> {
    this.busy.set(true);
    try {
      await this.store.postpone(this.shippingId(), this.stopId());
      localStorage.removeItem(draftKey(this.stopId()));
      void this.router.navigate(['/driver-portal']);
    } catch (err) {
      this.fail(err, 'Sin conexión, intenta otra vez');
    } finally {
      this.busy.set(false);
    }
  }

  goTo(step: Step): void {
    this.step.set(step);
    this.body()?.nativeElement.scrollTo({ top: 0 });
  }

  // ---------- Productos ----------
  choose(index: number, value: StopDeliveryStatus): void {
    const line = this.lines()[index];
    if (value === 'delivered') {
      this.patch(index, { delivered: line.ordered, reason: null, notes: '' });
      return;
    }
    this.editing.set({
      index,
      data: {
        title: line.product_name,
        partial:
          value === 'partial'
            ? { ordered: line.ordered, delivered: lineStatus(line) === 'partial' ? line.delivered : null, uom: line.uom_name }
            : null,
        reason: line.reason,
        notes: line.notes,
      },
    });
  }

  /** Cerrado, no la quiso…: un solo motivo para todos los productos. */
  rejectAll(): void {
    this.editing.set({
      index: null,
      data: { title: 'No se entregó nada', partial: null, reason: null, notes: '' },
    });
  }

  applyReason(result: ReasonSheetResult): void {
    const editing = this.editing();
    this.editing.set(null);
    if (!editing) return;
    if (editing.index !== null) {
      this.patch(editing.index, result);
      return;
    }
    this.lines.update((lines) => lines.map((line) => ({ ...line, ...result, delivered: 0 })));
    this.saveLines();
    this.goTo('evidence');
  }

  private patch(index: number, change: Partial<DeliveryLineDraft>): void {
    this.lines.update((lines) => lines.map((line, i) => (i === index ? { ...line, ...change } : line)));
    this.saveLines();
  }

  private saveLines(): void {
    localStorage.setItem(draftKey(this.stopId()), JSON.stringify(this.lines()));
  }

  /** Lo marcado antes de salir de la app, solo si la orden sigue teniendo los mismos productos. */
  private savedLines(stop: DeliveryStop): DeliveryLineDraft[] | null {
    if (stop.delivery_status || !stop.delivery_started_at) return null;
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey(stop.id)) ?? 'null') as DeliveryLineDraft[] | null;
      const same =
        saved?.length === stop.lines.length &&
        saved.every(
          (line, i) =>
            line.sales_order_detail_id === stop.lines[i].sales_order_detail_id &&
            line.ordered === stop.lines[i].ordered_quantity,
        );
      return same ? saved : null;
    } catch {
      return null;
    }
  }

  private linesFromQueue(stop: DeliveryStop): DeliveryLineDraft[] {
    const sent = new Map(this.queued()?.payload.lines?.map((line) => [line.sales_order_detail_id, line]));
    return draftLines(stop).map((line) => {
      const item = sent.get(line.sales_order_detail_id);
      return item
        ? { ...line, delivered: item.delivered_quantity, reason: item.reason ?? null, notes: item.notes ?? '' }
        : line;
    });
  }

  // ---------- Evidencia y envío ----------
  async onPhoto(event: Event): Promise<void> {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];
    field.value = '';
    if (!file) return;
    const blob = await compressImage(file);
    this.clearPhoto();
    this.photo.set(blob);
    this.photoPreview.set(URL.createObjectURL(blob));
  }

  private clearPhoto(): void {
    const url = this.photoPreview();
    if (url) URL.revokeObjectURL(url);
    this.photo.set(null);
    this.photoPreview.set(null);
  }

  async submit(): Promise<void> {
    const stop = this.stop();
    if (!stop || this.busy() || !this.hasEvidence()) return;
    this.busy.set(true);
    try {
      const queued = this.queued();
      const outcome = await this.store.report({
        shippingId: this.shippingId(),
        stopId: stop.id,
        folio: stop.folio ?? '',
        photo: this.photo() ?? queued?.photo ?? null,
        signature: (await this.signaturePad()?.toBlob()) ?? queued?.signature ?? null,
        payload: {
          status: this.result(),
          notes: this.notes().trim() || null,
          receiver_name: this.receiver().trim() || null,
          lines: this.lines().map((line) => ({
            sales_order_detail_id: line.sales_order_detail_id,
            delivered_quantity: line.delivered,
            reason: line.reason,
            notes: line.notes || null,
          })),
        },
      });
      localStorage.removeItem(draftKey(stop.id));
      this.toast.notify({
        message: outcome === 'sent' ? 'Entrega registrada' : 'Sin señal: quedó guardada y se envía sola',
        type: outcome === 'sent' ? 'success' : 'info',
        duration: 4000,
      });
      void this.router.navigate(['/driver-portal']);
    } catch (err) {
      this.fail(err, 'No se pudo guardar la entrega');
      void this.store.refresh({ tripId: this.shippingId() });
    } finally {
      this.busy.set(false);
    }
  }

  async discardQueued(): Promise<void> {
    await this.store.discardQueued(this.stopId());
    void this.router.navigate(['/driver-portal']);
  }

  private fail(err: unknown, fallback: string): void {
    this.toast.notify({ message: errorMessage(err, fallback), type: 'error', duration: 6000 });
  }
}
