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
import { DELIVERY_REASON_LABELS, PendingAction, StopDeliveryReason } from '../../models/delivery.model';
import { roundQty } from '../../utils/delivery-lines.util';

export interface ReturnLineSheetData {
  title: string;
  /** Un producto. Sin esto, la respuesta es para toda la orden. */
  product: { ordered: number; uom: string | null } | null;
  /** Se entregó una parte: pide cuánto recibió. */
  partial: boolean;
  delivered: number | null;
  damaged: number;
  reason: StopDeliveryReason | null;
  notes: string;
  action: PendingAction | null;
  /** La organización puede llevar lo que faltó en otra entrega. */
  asksNext: boolean;
}

export interface ReturnLineSheetResult {
  delivered: number;
  /** Merma; null = todo lo que regresa (respuesta para toda la orden). */
  damaged: number | null;
  reason: StopDeliveryReason;
  notes: string;
  action: PendingAction | null;
}

/** Retorno de unidad: qué pasó con lo que no se entregó y qué sigue. */
@Component({
  selector: 'app-return-line-sheet',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './return-line-sheet.component.html',
  styleUrls: ['../delivery-reason-sheet/delivery-reason-sheet.component.scss', './return-line-sheet.component.scss'],
})
export class ReturnLineSheetComponent {
  readonly data = input.required<ReturnLineSheetData>();
  readonly confirmed = output<ReturnLineSheetResult>();
  readonly closed = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly reasons = Object.entries(DELIVERY_REASON_LABELS) as [StopDeliveryReason, string][];
  readonly quantity = linkedSignal(() => (this.data().partial ? this.data().delivered : 0));
  readonly reason = linkedSignal(() => this.data().reason);
  readonly notes = linkedSignal(() => this.data().notes);
  readonly action = linkedSignal(() => this.data().action);
  /** Merma escrita a mano; null = todo lo que regresa. */
  private readonly typedDamaged = linkedSignal<number | null>(() =>
    this.data().damaged > 0 ? this.data().damaged : null,
  );

  readonly quantityOk = computed(() => {
    const { partial, product } = this.data();
    const value = this.quantity();
    return !partial || (value != null && value > 0 && value < (product?.ordered ?? 0));
  });
  /** Lo que faltó entregar de este producto. */
  readonly left = computed(() => roundQty((this.data().product?.ordered ?? 0) - (this.quantity() ?? 0)));
  readonly leftLabel = computed(() => {
    const product = this.data().product;
    if (!product) return 'lo que no se entregó';
    return `${this.left()} ${product.uom ?? ''}`.trim();
  });
  readonly damaged = computed(() => Math.min(this.typedDamaged() ?? this.left(), this.left()));
  /** Qué falta contestar, dicho en el botón. */
  readonly missing = computed(() => {
    if (!this.quantityOk()) return `Pon cuánto recibió (menos de ${this.data().product!.ordered})`;
    if (!this.reason()) return 'Elige por qué no se entregó';
    if (this.reason() === 'other' && !this.notes().trim()) return 'Escribe el motivo';
    if (this.data().asksNext && !this.action()) return 'Elige si se le lleva después';
    return null;
  });

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  setQuantity(raw: string): void {
    this.quantity.set(this.parse(raw));
  }

  step(delta: number): void {
    const max = this.data().product?.ordered ?? 0;
    this.quantity.update((value) => Math.min(max, Math.max(0, roundQty((value ?? 0) + delta))));
  }

  setDamaged(raw: string): void {
    this.typedDamaged.set(this.parse(raw));
  }

  confirm(): void {
    const reason = this.reason();
    if (this.missing() || !reason) return;
    this.confirmed.emit({
      delivered: this.quantity() ?? 0,
      damaged: reason !== 'damaged' ? 0 : this.data().product ? this.damaged() : null,
      reason,
      notes: reason === 'other' ? this.notes().trim() : '',
      action: this.data().asksNext ? this.action() : null,
    });
  }

  onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.closed.emit();
  }

  private parse(raw: string): number | null {
    const value = Number(raw.replace(',', '.'));
    return raw.trim() && Number.isFinite(value) && value >= 0 ? roundQty(value) : null;
  }
}
