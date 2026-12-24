import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import {
  ArrowLeftRight, ArrowRight, ClipboardCheck, FileText, LucideAngularModule, LucideIconData, Package, ShoppingCart, Truck,
  UserCheck, Users, Warehouse, X,
} from 'lucide-angular';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { WarehouseRemovalResult, WarehouseRemovalSummary } from '../../models/warehouse.model';
import { WarehouseService } from '../../services/warehouse.service';

export interface WarehouseRemovalDialogData {
  warehouse: { id: string; name: string };
  /** Nombres como están ahora en el modal de sucursal (pueden no estar guardados); sin los que ya se quitaron. */
  currentNames: Record<string, string>;
}

/** Quitar un almacén con historia: describe todo lo que tiene, pregunta a dónde moverlo y lo deja inactivo. */
@Component({
  selector: 'app-warehouse-removal-dialog',
  standalone: true,
  imports: [DecimalPipe, LucideAngularModule, SpinnerComponent],
  templateUrl: './warehouse-removal-dialog.component.html',
  styleUrl: './warehouse-removal-dialog.component.scss',
})
export class WarehouseRemovalDialogComponent implements OnInit {
  readonly dialogRef = inject<MatDialogRef<WarehouseRemovalDialogComponent, WarehouseRemovalResult>>(MatDialogRef);
  readonly data = inject<WarehouseRemovalDialogData>(MAT_DIALOG_DATA);
  private readonly warehouses = inject(WarehouseService);
  private readonly toast = inject(ToastService);

  readonly X = X;
  readonly ArrowRight = ArrowRight;
  readonly icons: Record<string, LucideIconData> = {
    stock: Package,
    orders: ShoppingCart,
    transfers: ArrowLeftRight,
    purchases: Warehouse,
    audits: ClipboardCheck,
    quotations: FileText,
    shippings: Truck,
    customers: Users,
    users: UserCheck,
  };
  readonly summary = signal<WarehouseRemovalSummary | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly destinationId = signal('');
  readonly saving = signal(false);

  readonly destinations = computed(() =>
    (this.summary()?.destinations ?? [])
      .filter((item) => item.id in this.data.currentNames)
      .map((item) => ({ ...item, name: this.data.currentNames[item.id] || item.name })),
  );
  readonly destinationName = computed(
    () => this.destinations().find((item) => item.id === this.destinationId())?.name ?? '',
  );
  readonly needsDestination = computed(() => (this.summary()?.dependencies.length ?? 0) > 0);
  readonly canRemove = computed(() => {
    const info = this.summary();
    return !!info && !info.blocker && (info.dependencies.length > 0 || info.status !== 'inactive');
  });

  constructor() {
    this.dialogRef.addPanelClass('fd-dialog-panel');
  }

  ngOnInit(): void {
    this.warehouses.getRemovalSummary(this.data.warehouse.id).subscribe({
      next: (summary) => this.summary.set(summary),
      error: (error) => this.loadError.set(resolveHttpErrorMessage(error, 'No se pudo revisar el almacén')),
    });
  }

  confirm(): void {
    if (this.saving() || !this.canRemove() || (this.needsDestination() && !this.destinationId())) return;
    this.saving.set(true);
    this.dialogRef.disableClose = true;
    this.warehouses.removeWarehouse(this.data.warehouse.id, this.destinationId() || null).subscribe({
      next: (result) => {
        this.toast.notify({
          message: result.destination
            ? `Todo lo de ${this.data.warehouse.name} pasó a ${this.destinationName() || result.destination.name}. El almacén quedó inactivo.`
            : 'El almacén quedó inactivo.',
          type: 'success',
          duration: 6000,
        });
        this.dialogRef.close(result);
      },
      error: (error) => {
        this.saving.set(false);
        this.dialogRef.disableClose = false;
        this.toast.notify({ message: resolveHttpErrorMessage(error, 'No se pudo quitar el almacén'), type: 'error', duration: 7000 });
      },
    });
  }
}
