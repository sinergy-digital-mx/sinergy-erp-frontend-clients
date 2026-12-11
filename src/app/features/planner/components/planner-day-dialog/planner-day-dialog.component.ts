import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { Component, computed, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, Truck, UserRound, X } from 'lucide-angular';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { PlannerCard, PlannerShipmentCard } from '../../models/planner.model';
import { PlannerInvoiceBadgeComponent } from '../planner-invoice-badge/planner-invoice-badge.component';
import { ShipmentCrew, shipmentCrew, shipmentTripHint } from '../../utils/planner-crew.util';

export interface PlannerDayDialogData {
  /** Título del día, p. ej. «Jueves Dic 10 26». */
  title: string;
  /** Día (YYYY-MM-DD) al que pertenecen los envíos. */
  date: string;
  /** `items` son los mismos arreglos del tablero; `color` el mismo del envío; `locked` si el viaje ya salió. */
  shipments: { shipment: PlannerShipmentCard; items: PlannerCard[]; color?: string; locked?: boolean }[];
  loose: PlannerCard[];
  canUpdate: boolean;
  /** Guarda el movimiento con la lógica del tablero. */
  drop: (event: CdkDragDrop<PlannerCard[]>, target: { date: string | null; shipmentId: string | null }) => void;
}

interface DayBlock {
  key: string;
  crew: ShipmentCrew | null;
  hint: string;
  color: string;
  pending: boolean;
  locked: boolean;
  shipmentId: string | null;
  items: PlannerCard[];
}

/**
 * Vista del día a pantalla completa, como la hoja de control de logística: bloques por
 * envío (unidad y chofer arriba) con sus pedidos, acomodados en columnas para ver 30+ envíos.
 * Mismo estilo que las tarjetas del planificador: folio, estado y «F» si está facturada.
 * Se arrastran pedidos entre envíos igual que en el tablero.
 */
@Component({
  selector: 'app-planner-day-dialog',
  standalone: true,
  imports: [LucideAngularModule, PlannerInvoiceBadgeComponent, CdkDropListGroup, CdkDropList, CdkDrag],
  templateUrl: './planner-day-dialog.component.html',
  styleUrl: './planner-day-dialog.component.scss',
})
export class PlannerDayDialogComponent {
  readonly X = X;
  readonly Truck = Truck;
  readonly UserRound = UserRound;

  readonly data = inject<PlannerDayDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<PlannerDayDialogComponent>);
  private readonly dialog = inject(MatDialog);

  readonly blocks = computed<DayBlock[]>(() => {
    const blocks: DayBlock[] = this.data.shipments.map((group, index) => ({
      key: group.shipment.id,
      crew: shipmentCrew(group.shipment, index),
      hint: shipmentTripHint(group.shipment),
      color: group.color || '#6366f1',
      pending: !group.shipment.shipping_id,
      locked: !!group.locked,
      shipmentId: group.shipment.id,
      items: group.items,
    }));
    // «Sin envío» siempre visible para poder soltar ahí.
    blocks.push({
      key: 'loose',
      crew: null,
      hint: '',
      color: '#94a3b8',
      pending: false,
      locked: false,
      shipmentId: null,
      items: this.data.loose,
    });
    return blocks;
  });

  readonly orderCount = computed(() => this.blocks().reduce((sum, block) => sum + block.items.length, 0));
  readonly invoicedCount = computed(() =>
    this.blocks().reduce((sum, block) => sum + block.items.filter((card) => card.invoice).length, 0),
  );

  statusClass(status: string): string {
    const base = 'dt-status-pill';
    switch (status) {
      case 'Creada':
        return `${base} dt-status-pill--info`;
      case 'En Selección':
        return `${base} dt-status-pill--warning`;
      case 'Lista para entrega':
        return `${base} dt-status-pill--sky`;
      case 'En cola':
        return `${base} dt-status-pill--teal`;
      default:
        return `${base} dt-status-pill--neutral`;
    }
  }

  /** Tras arrastrar no se abre la orden con el clic que suelta la tarjeta. */
  private dragged = false;

  onDragStarted(): void {
    this.dragged = true;
  }

  onDragEnded(): void {
    setTimeout(() => (this.dragged = false));
  }

  onDrop(event: CdkDragDrop<PlannerCard[]>, block: DayBlock): void {
    this.data.drop(event, { date: this.data.date, shipmentId: block.shipmentId });
  }

  openOrder(card: PlannerCard): void {
    if (this.dragged) return;
    this.dialog.open(SalesOrderDetailDialogComponent, {
      ...ORDER_DETAIL_DIALOG_OPTIONS,
      data: { orderId: card.sales_order_id },
    });
  }

  close(): void {
    this.ref.close();
  }
}
