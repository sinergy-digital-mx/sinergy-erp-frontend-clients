import { Component, computed, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, Truck, UserRound, X } from 'lucide-angular';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { PlannerCard, PlannerShipmentCard } from '../../models/planner.model';
import { PlannerInvoiceBadgeComponent } from '../planner-invoice-badge/planner-invoice-badge.component';
import { shipmentCrew, shipmentTripHint } from '../../utils/planner-crew.util';

export interface PlannerDayDialogData {
  /** Título del día, p. ej. «Jueves 10 de diciembre». */
  title: string;
  shipments: { shipment: PlannerShipmentCard; items: PlannerCard[] }[];
  loose: PlannerCard[];
}

/**
 * Vista del día a pantalla completa, como la hoja de control de logística:
 * una columna por envío (encabezado naranja con unidad y chofer) y sus pedidos abajo.
 */
@Component({
  selector: 'app-planner-day-dialog',
  standalone: true,
  imports: [LucideAngularModule, PlannerInvoiceBadgeComponent],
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

  readonly orderCount = computed(
    () => this.data.shipments.reduce((sum, group) => sum + group.items.length, 0) + this.data.loose.length,
  );
  readonly invoicedCount = computed(
    () =>
      this.data.shipments.reduce((sum, group) => sum + group.items.filter((card) => card.invoice).length, 0) +
      this.data.loose.filter((card) => card.invoice).length,
  );

  crewOf(shipment: PlannerShipmentCard, index: number) {
    return shipmentCrew(shipment, index);
  }

  tripHint(shipment: PlannerShipmentCard): string {
    return shipmentTripHint(shipment);
  }

  openOrder(card: PlannerCard): void {
    this.dialog.open(SalesOrderDetailDialogComponent, {
      ...ORDER_DETAIL_DIALOG_OPTIONS,
      data: { orderId: card.sales_order_id },
    });
  }

  close(): void {
    this.ref.close();
  }
}
