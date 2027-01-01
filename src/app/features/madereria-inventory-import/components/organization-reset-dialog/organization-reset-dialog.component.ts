import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { catchError, map, of, switchMap, takeWhile, timer } from 'rxjs';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import {
  OrganizationResetPreview,
  OrganizationResetState,
} from '../../models/madereria-inventory-import.model';
import { MadereriaInventoryImportService } from '../../services/madereria-inventory-import.service';

const CONFIRMATION = 'ELIMINAR';
const POLL_MS = 1000;
const LABELS: Record<string, string> = {
  inv_s_batches: 'Inventario (lotes)',
  inv_s_sales_orders: 'Órdenes de venta',
  inv_s_purchase_order_batch: 'Órdenes de compra',
  inv_s_inventory_transfers: 'Transferencias',
  inv_s_inventory_audits: 'Auditorías',
  shippings: 'Envíos',
  inv_s_quotations: 'Cotizaciones y anticipos',
  pos_daily_shifts: 'Cortes de caja',
};

/** Borrar los datos de prueba antes de entrar a producción. Pide escribir ELIMINAR. */
@Component({
  selector: 'app-organization-reset-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './organization-reset-dialog.component.html',
  styleUrl: './organization-reset-dialog.component.scss',
})
export class OrganizationResetDialogComponent {
  readonly X = X;
  readonly confirmationWord = CONFIRMATION;
  readonly preview = inject<OrganizationResetPreview>(MAT_DIALOG_DATA);
  private readonly service = inject(MadereriaInventoryImportService);
  private readonly dialogRef = inject(MatDialogRef<OrganizationResetDialogComponent>);
  private readonly destroyRef = inject(DestroyRef);

  readonly confirmation = signal('');
  readonly includeQuotations = signal(false);
  readonly state = signal<OrganizationResetState | null>(null);
  readonly starting = signal(false);
  readonly error = signal('');

  readonly running = computed(() => this.starting() || this.state()?.status === 'running');
  readonly done = computed(() => this.state()?.status === 'completed');
  readonly canConfirm = computed(
    () => !this.running() && !this.preview.locked_reason && this.confirmation().trim().toUpperCase() === CONFIRMATION,
  );
  readonly main = this.rows(Object.keys(LABELS).slice(0, 6));
  readonly optional = this.rows(Object.keys(LABELS).slice(6));
  readonly deletedRows = computed(() => (this.includeQuotations() ? [...this.main, ...this.optional] : this.main));

  constructor() {
    this.dialogRef.addPanelClass('trf-modal-panel');
    if (this.preview.state.status === 'running') this.follow(this.preview.state);
  }

  confirm(): void {
    if (!this.canConfirm()) return;
    this.error.set('');
    this.starting.set(true);
    this.service
      .startReset(this.confirmation(), this.includeQuotations())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (state) => this.follow(state),
        error: (err) => {
          this.starting.set(false);
          this.error.set(resolveHttpErrorMessage(err, 'No se pudo iniciar el borrado'));
        },
      });
  }

  close(): void {
    if (!this.running()) this.dialogRef.close(this.done());
  }

  private follow(state: OrganizationResetState): void {
    this.dialogRef.disableClose = true;
    this.starting.set(false);
    this.state.set(state);
    timer(POLL_MS, POLL_MS)
      .pipe(
        // Un corte de red no detiene el borrado: se vuelve a preguntar.
        switchMap(() => this.service.getResetStatus().pipe(catchError(() => of(null)))),
        map((next) => next ?? this.state()!),
        takeWhile((next) => next.status === 'running', true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((next) => {
        // El servidor se reinició a la mitad: el borrado es todo o nada, así que no se aplicó.
        const interrupted = next.status === 'idle';
        this.state.set(interrupted ? { ...next, status: 'failed' } : next);
        if (next.status === 'running') return;
        this.dialogRef.disableClose = false;
        if (next.status !== 'completed') {
          this.error.set(next.error || 'El borrado se interrumpió. Cierra esta ventana y revisa los totales.');
        }
      });
  }

  private rows(tables: string[]) {
    return tables.map((table) => ({
      table,
      label: LABELS[table],
      total: this.preview.counts.find((item) => item.table === table)?.total ?? 0,
    }));
  }
}
