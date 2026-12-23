import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { DELIVERY_REASON_LABELS, StopDeliveryReason } from '../../models/delivery.model';
import { roundQty } from '../../utils/delivery-lines.util';

export interface ReasonSheetData {
  title: string;
  /** Con cantidad: entrega parcial de un producto. Sin ella: no se entregó. */
  partial: { ordered: number; delivered: number | null; uom: string | null } | null;
  reason: StopDeliveryReason | null;
  notes: string;
}

export interface ReasonSheetResult {
  delivered: number;
  reason: StopDeliveryReason;
  notes: string;
}

/** Ventana chica del chofer: cuánto se entregó de un producto y por qué regresa el resto. */
@Component({
  selector: 'app-delivery-reason-sheet',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './delivery-reason-sheet.component.html',
  styleUrl: './delivery-reason-sheet.component.scss',
})
export class DeliveryReasonSheetComponent {
  readonly data = input.required<ReasonSheetData>();
  readonly confirmed = output<ReasonSheetResult>();
  readonly closed = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly reasons = Object.entries(DELIVERY_REASON_LABELS) as [StopDeliveryReason, string][];
  readonly quantity = linkedSignal(() => this.data().partial?.delivered ?? null);
  readonly reason = linkedSignal(() => this.data().reason);
  readonly notes = linkedSignal(() => this.data().notes);

  /** Parcial: algo se entregó y algo regresa. */
  readonly quantityOk = computed(() => {
    const partial = this.data().partial;
    const value = this.quantity();
    return !partial || (value != null && value > 0 && value < partial.ordered);
  });
  readonly returned = computed(() => roundQty((this.data().partial?.ordered ?? 0) - (this.quantity() ?? 0)));
  /** Qué falta, dicho antes de que toque Guardar. */
  readonly missing = computed(() => {
    if (!this.quantityOk()) return `Pon cuánto entregaste (menos de ${this.data().partial!.ordered})`;
    if (!this.reason()) return 'Elige por qué';
    if (this.reason() === 'other' && !this.notes().trim()) return 'Escribe el motivo';
    return null;
  });

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  setQuantity(raw: string): void {
    const value = Number(raw.replace(',', '.'));
    this.quantity.set(raw.trim() && Number.isFinite(value) ? roundQty(value) : null);
  }

  step(delta: number): void {
    const max = this.data().partial?.ordered ?? 0;
    this.quantity.update((value) => Math.min(max, Math.max(0, roundQty((value ?? 0) + delta))));
  }

  confirm(): void {
    const reason = this.reason();
    if (this.missing() || !reason) return;
    this.confirmed.emit({ delivered: this.quantity() ?? 0, reason, notes: this.notes().trim() });
  }

  onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.closed.emit();
  }
}
