import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { forkJoin } from 'rxjs';
import { Shipping, ShippingListItem } from '../../models/shipping.model';
import { ShippingService } from '../../services/shipping.service';

export interface MoveStopDialogData {
  shippingId: string;
  billingBranchId: string;
  salesOrderId: string;
  orderLabel: string;
}

/** Pasa una orden a otro viaje abierto de la misma sucursal, o la quita para enviarla después. */
@Component({
  selector: 'app-move-stop-dialog',
  standalone: true,
  imports: [DatePipe, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './move-stop-dialog.component.html',
  styleUrl: './move-stop-dialog.component.scss',
})
export class MoveStopDialogComponent {
  readonly X = X;
  readonly data = inject<MoveStopDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<MoveStopDialogComponent, Shipping | undefined>);
  private readonly api = inject(ShippingService);

  readonly trips = signal<ShippingListItem[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  /** Sin elegir · `null` = quitarla y dejarla libre · id = viaje destino. */
  readonly target = signal<string | null | undefined>(undefined);
  readonly action = computed(() => {
    if (this.saving()) return 'Guardando…';
    return this.target() === null ? 'Quitar del viaje' : 'Pasar la orden';
  });

  constructor() {
    const query = { limit: 100, billing_branch_id: this.data.billingBranchId };
    forkJoin([
      this.api.getShippings({ ...query, status: 'En Ruta' }),
      this.api.getShippings({ ...query, status: 'Creado' }),
    ])
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: ([onRoute, created]) => {
          this.trips.set(
            [...onRoute.data, ...created.data].filter(
              (trip) =>
                trip.id !== this.data.shippingId &&
                !trip.return_started_at &&
                !(trip.carta_porte_uuid && trip.carta_porte_environment !== 'demo'),
            ),
          );
          this.loading.set(false);
        },
        error: () => {
          this.error.set('No se pudieron cargar los viajes');
          this.loading.set(false);
        },
      });
  }

  save(): void {
    const target = this.target();
    if (target === undefined || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.api
      .moveStop(this.data.shippingId, this.data.salesOrderId, target)
      .subscribe({
        next: (shipping) => this.dialogRef.close(shipping),
        error: (err) => {
          this.saving.set(false);
          this.error.set(err?.error?.message || 'No se pudo mover la orden');
        },
      });
  }

  close(): void {
    this.dialogRef.close();
  }
}
