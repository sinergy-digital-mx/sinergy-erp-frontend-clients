import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { Download, LucideAngularModule, Trash2 } from 'lucide-angular';
import { Subscription, retry, switchMap, takeWhile, timer } from 'rxjs';
import { PageHeaderComponent, StatStripComponent } from '../../../../core/components/list-page';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { Branch } from '../../../settings/models/branch.model';
import { FiscalConfiguration } from '../../../settings/models/fiscal-configuration.model';
import { Warehouse } from '../../../settings/models/warehouse.model';
import { BranchService } from '../../../settings/services/branch.service';
import { FiscalConfigurationService } from '../../../settings/services/fiscal-configuration.service';
import { WarehouseService } from '../../../settings/services/warehouse.service';
import { OrganizationResetDialogComponent } from '../../components/organization-reset-dialog/organization-reset-dialog.component';
import { MADERERIA_INVENTORY_IMPORT_PERMISSIONS } from '../../config/permissions.config';
import {
  MadereriaInventoryImportJob,
  MadereriaInventoryImportResult,
  OrganizationResetPreview,
  StockMode,
  WarehouseStock,
} from '../../models/madereria-inventory-import.model';
import { MadereriaInventoryImportService } from '../../services/madereria-inventory-import.service';
import { downloadImportResult } from '../../utils/import-result-excel';

const POLL_INTERVAL_MS = 900;

@Component({
  selector: 'app-madereria-inventory-import-page',
  standalone: true,
  imports: [CommonModule, LucideAngularModule, PageHeaderComponent, StatStripComponent],
  templateUrl: './madereria-inventory-import-page.component.html',
  styleUrl: './madereria-inventory-import-page.component.scss',
})
export class MadereriaInventoryImportPageComponent implements OnInit {
  readonly Trash2 = Trash2;
  readonly Download = Download;

  private readonly destroyRef = inject(DestroyRef);
  private readonly fiscalService = inject(FiscalConfigurationService);
  private readonly branchService = inject(BranchService);
  private readonly warehouseService = inject(WarehouseService);
  private readonly importService = inject(MadereriaInventoryImportService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  private branchesSub?: Subscription;
  private warehousesSub?: Subscription;
  private stockSub?: Subscription;

  readonly canImport = this.auth.hasAdminRole() || this.auth.hasPermission(MADERERIA_INVENTORY_IMPORT_PERMISSIONS.create);

  readonly companies = signal<FiscalConfiguration[]>([]);
  readonly branches = signal<Branch[]>([]);
  readonly warehouses = signal<Warehouse[]>([]);
  readonly companyId = signal('');
  readonly branchId = signal('');
  readonly warehouseId = signal('');
  readonly stock = signal<WarehouseStock | null>(null);
  readonly stockLoading = signal(false);
  /** Sin valor de inicio: el usuario decide si la existencia se suma o se reemplaza. */
  readonly stockMode = signal<StockMode | null>(null);
  readonly file = signal<File | null>(null);
  readonly fileError = signal('');
  readonly importing = signal(false);
  readonly job = signal<MadereriaInventoryImportJob | null>(null);
  readonly result = signal<MadereriaInventoryImportResult | null>(null);
  readonly resetPreview = signal<OrganizationResetPreview | null>(null);

  readonly asksStockMode = computed(() => !!this.stock()?.batches);
  readonly canSubmit = computed(
    () =>
      this.canImport &&
      !this.importing() &&
      !this.stockLoading() &&
      !!this.file() &&
      !!this.warehouseId() &&
      (!this.asksStockMode() || !!this.stockMode()),
  );
  readonly percent = computed(() => Math.min(100, Math.max(0, this.job()?.percent ?? 0)));
  readonly stats = computed(() => {
    const result = this.result();
    if (!result) return [];
    return [
      { key: 'created', label: 'Productos creados', count: result.products_created.length, tone: 'good' as const, clickable: false },
      { key: 'existing', label: 'Ya existían', count: result.products_existing, clickable: false },
      { key: 'batches', label: 'Lotes', count: result.batches_created, clickable: false },
      { key: 'prices', label: 'Precios nuevos', count: result.prices_created, clickable: false },
      { key: 'costs', label: 'Costos guardados', count: result.costs_created + result.costs_updated, clickable: false },
    ];
  });
  readonly errors = computed(() =>
    (this.result()?.errors ?? []).map((item) =>
      typeof item === 'string' ? item : `Fila ${item.row_number} · ${item.sku}: ${item.message ?? item.reason}`,
    ),
  );

  ngOnInit(): void {
    this.fiscalService
      .listFiscalConfigurations({ status: 'active', limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.companies.set(this.unwrapList<FiscalConfiguration>(res)),
        error: (err) => this.toast.error(resolveHttpErrorMessage(err, 'Error al cargar razones sociales')),
      });
    this.loadReset();
  }

  selectCompany(id: string): void {
    this.companyId.set(id);
    this.branches.set([]);
    this.selectBranch('');
    this.branchesSub?.unsubscribe();
    if (!id) return;
    this.branchesSub = this.branchService
      .getBranches(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.branches.set(this.unwrapList<Branch>(res)),
        error: (err) => this.toast.error(resolveHttpErrorMessage(err, 'Error al cargar sucursales')),
      });
  }

  selectBranch(id: string): void {
    this.branchId.set(id);
    this.warehouses.set([]);
    this.selectWarehouse('');
    this.warehousesSub?.unsubscribe();
    if (!id) return;
    this.warehousesSub = this.warehouseService
      .getWarehouses({ billing_branch_id: id, status: 'active', limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.warehouses.set(res.data ?? []),
        error: (err) => this.toast.error(resolveHttpErrorMessage(err, 'Error al cargar almacenes')),
      });
  }

  selectWarehouse(id: string): void {
    this.warehouseId.set(id);
    this.stock.set(null);
    this.stockMode.set(null);
    this.stockLoading.set(false);
    this.stockSub?.unsubscribe();
    if (!id || !this.canImport) return;
    this.stockLoading.set(true);
    this.stockSub = this.importService
      .getWarehouseStock(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (stock) => {
          this.stock.set(stock);
          this.stockLoading.set(false);
        },
        error: (err) => {
          this.stockLoading.set(false);
          this.toast.error(resolveHttpErrorMessage(err, 'No se pudo revisar la existencia del almacén'));
        },
      });
  }

  selectFile(input: HTMLInputElement): void {
    const file = input.files?.[0] ?? null;
    const valid = !file || /\.xlsx?$/i.test(file.name);
    this.fileError.set(valid ? '' : 'Solo se permiten archivos .xls o .xlsx');
    this.file.set(valid ? file : null);
    // Permite volver a elegir el mismo archivo después de corregirlo.
    input.value = '';
  }

  submit(): void {
    const file = this.file();
    if (!this.canSubmit() || !file) return;
    this.importing.set(true);
    this.job.set(null);
    this.result.set(null);
    this.importService
      .startImport({
        file,
        fiscal_configuration_id: this.companyId(),
        billing_branch_id: this.branchId(),
        warehouse_id: this.warehouseId(),
        stock_mode: this.stockMode(),
      })
      .pipe(
        switchMap((job) => {
          this.job.set(job);
          return timer(POLL_INTERVAL_MS, POLL_INTERVAL_MS).pipe(switchMap(() =>
            // Un corte breve de red no detiene la importación en el servidor.
            this.importService.getJob(job.id).pipe(retry({ count: 5, delay: 1500 })),
          ));
        }),
        takeWhile((job) => job.status === 'queued' || job.status === 'processing', true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (job) => {
          this.job.set(job);
          if (job.status === 'completed') this.finish(job.result);
          if (job.status === 'failed') this.fail(job.error?.trim() || 'La importación falló y no se guardó nada.');
        },
        error: (err) => this.fail(resolveHttpErrorMessage(err, 'No se pudo importar el inventario')),
      });
  }

  async download(): Promise<void> {
    const result = this.result();
    if (!result) return;
    try {
      await downloadImportResult(result);
    } catch {
      this.toast.error('No se pudo generar el Excel');
    }
  }

  openReset(): void {
    // Se vuelven a pedir los totales: pudieron cambiar desde que se abrió la pantalla.
    this.importService
      .getResetPreview()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (preview) => this.showReset(preview),
        error: (err) => this.toast.error(resolveHttpErrorMessage(err, 'No se pudieron contar los datos')),
      });
  }

  private showReset(preview: OrganizationResetPreview): void {
    this.dialog
      .open(OrganizationResetDialogComponent, { data: preview, width: '520px', maxWidth: '96vw' })
      .afterClosed()
      .subscribe((done) => {
        if (done) {
          this.result.set(null);
          this.selectWarehouse(this.warehouseId());
        }
        this.loadReset();
      });
  }

  private finish(result: MadereriaInventoryImportResult | null): void {
    this.importing.set(false);
    this.result.set(result);
    this.file.set(null);
    this.selectWarehouse(this.warehouseId());
    this.loadReset();
    if (result?.errors.length) this.toast.warning('Importación terminada con renglones por revisar.');
    else this.toast.success('Importación terminada.');
  }

  private fail(message: string): void {
    this.importing.set(false);
    this.toast.error(message);
  }

  private loadReset(): void {
    this.importService
      .getResetPreview()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (preview) => this.resetPreview.set(preview.can_reset ? preview : null),
        error: () => this.resetPreview.set(null),
      });
  }

  private unwrapList<T>(res: unknown): T[] {
    if (Array.isArray(res)) return res as T[];
    const data = (res as { data?: unknown } | null)?.data;
    return Array.isArray(data) ? (data as T[]) : [];
  }
}
