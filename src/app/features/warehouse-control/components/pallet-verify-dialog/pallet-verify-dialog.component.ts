import { Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { forkJoin } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import {
  jobCustomerName,
  taskLinePickedQty,
  taskLineSalesOrderedQty,
  VerifyIssue,
  WarehouseControlJob,
  WarehouseControlTask,
  WarehouseControlTaskLine,
} from '../../models/warehouse-control.model';
import { WarehouseControlService } from '../../services/warehouse-control.service';

export interface PalletVerifyDialogData {
  job: WarehouseControlJob;
}

/** Resultado: 'verified' (quedó armada) o 'returned' (se regresó a algún almacén). */
export type PalletVerifyResult = 'verified' | 'returned' | undefined;

/** Estado de cada producto al verificar: ok o el problema que se vio. */
type LineMark = 'ok' | VerifyIssue;

export const VERIFY_ISSUE_LABEL: Record<VerifyIssue, string> = {
  missing: 'Falta',
  excess: 'Sobra',
  qty: 'Cantidad distinta',
};

/**
 * Verificación de tarima: el verificador revisa cada producto contra lo pedido y lo surtido.
 * Si todo coincide, la tarima queda armada (Lista para envío). Si algo no coincide, se regresa
 * la tarea al almacén (frío/seco) con los productos marcados y una nota.
 */
@Component({
  selector: 'app-pallet-verify-dialog',
  standalone: true,
  imports: [MatDialogModule],
  templateUrl: './pallet-verify-dialog.component.html',
  styleUrl: './pallet-verify-dialog.component.scss',
})
export class PalletVerifyDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<PalletVerifyDialogComponent, PalletVerifyResult>);
  private readonly data = inject<PalletVerifyDialogData>(MAT_DIALOG_DATA);
  private readonly service = inject(WarehouseControlService);
  private readonly toast = inject(ToastService);

  readonly job = this.data.job;
  readonly issueLabels = VERIFY_ISSUE_LABEL;
  readonly issues: VerifyIssue[] = ['missing', 'excess', 'qty'];
  readonly marks = signal<Record<string, LineMark>>({});
  readonly notes = signal<Record<string, string>>({});
  readonly acting = signal(false);

  readonly tasks = computed<WarehouseControlTask[]>(() =>
    [...(this.job.tasks ?? [])]
      .filter((task) => task.status !== 'cancelled')
      .sort((a, b) => this.kindRank(a) - this.kindRank(b)),
  );
  private readonly allLines = computed(() => this.tasks().flatMap((task) => task.lines ?? []));
  readonly checkedCount = computed(() => this.allLines().filter((line) => this.marks()[line.id]).length);
  readonly issueCount = computed(
    () => this.allLines().filter((line) => (this.marks()[line.id] ?? 'ok') !== 'ok').length,
  );
  /** Almacenes con algo marcado: son los que se regresan. */
  readonly tasksWithIssues = computed(() =>
    this.tasks().filter(
      (task) =>
        (task.lines ?? []).some((line) => (this.marks()[line.id] ?? 'ok') !== 'ok') ||
        !!this.notes()[task.id]?.trim(),
    ),
  );
  readonly allChecked = computed(() => this.allLines().length > 0 && this.checkedCount() === this.allLines().length);

  // ── Faltante → otra orden (interruptor «Faltantes en otra orden» de la organización) ──
  readonly backorderEnabled = signal(false);
  /** Por línea de la OV: true = todo ese producto se va en la otra orden. */
  readonly moveAll = signal<Record<string, boolean>>({});
  readonly backorderDate = signal(tomorrowIso());
  readonly minDate = todayIso();
  /** Productos que no salieron completos (con peso: solo si no salió nada). */
  readonly shortLines = computed(() =>
    this.allLines().filter((line) => {
      if (!line.sales_order_detail_id) return false;
      const picked = taskLinePickedQty(line);
      return line.weighed ? picked <= 0.0005 : picked + 0.0005 < taskLineSalesOrderedQty(line);
    }),
  );
  readonly hasBackorder = computed(() => this.backorderEnabled() && this.shortLines().length > 0);

  constructor() {
    this.service.getSettings().subscribe({
      next: (settings) => this.backorderEnabled.set(!!settings.backorder_on_shortage),
      error: () => this.backorderEnabled.set(false),
    });
  }

  /** Lo que falta (pedido − surtido) en la unidad de venta. */
  missing(line: WarehouseControlTaskLine): string {
    const picked = taskLinePickedQty(line);
    const ordered = taskLineSalesOrderedQty(line);
    return this.fmt(this.isMoveAll(line) ? ordered : Math.max(0, ordered - picked));
  }

  /** Salió algo de ese producto: se puede entregar lo que hay. */
  canSplit(line: WarehouseControlTaskLine): boolean {
    return !line.weighed && taskLinePickedQty(line) > 0.0005;
  }

  isMoveAll(line: WarehouseControlTaskLine): boolean {
    return !this.canSplit(line) || this.moveAll()[line.sales_order_detail_id!] === true;
  }

  setMoveAll(line: WarehouseControlTaskLine, value: boolean): void {
    const id = line.sales_order_detail_id;
    if (!id) return;
    this.moveAll.update((current) => ({ ...current, [id]: value }));
  }

  setBackorderDate(event: Event): void {
    this.backorderDate.set((event.target as HTMLInputElement).value);
  }

  customerName(): string {
    return jobCustomerName(this.job);
  }

  warehouseLabel(task: WarehouseControlTask): string {
    const kind = task.warehouse?.storage_kind;
    const name = task.warehouse?.name || task.warehouse_name || 'Almacén';
    return kind === 'cold' ? `Frío · ${name}` : kind === 'dry' ? `Seco · ${name}` : name;
  }

  kindClass(task: WarehouseControlTask): string {
    return task.warehouse?.storage_kind === 'cold' ? 'pv-wh--cold' : task.warehouse?.storage_kind === 'dry' ? 'pv-wh--dry' : '';
  }

  ordered(line: WarehouseControlTaskLine): string {
    return this.fmt(taskLineSalesOrderedQty(line));
  }

  picked(line: WarehouseControlTaskLine): string {
    return this.fmt(taskLinePickedQty(line));
  }

  /** Con peso, se muestra la diferencia (5 → 4.88 = −0.12). */
  weightDiff(line: WarehouseControlTaskLine): string | null {
    if (!line.weighed) return null;
    const diff = taskLinePickedQty(line) - taskLineSalesOrderedQty(line);
    if (Math.abs(diff) < 0.0005) return null;
    return `${diff > 0 ? '+' : '−'}${this.fmt(Math.abs(diff))}`;
  }

  differs(line: WarehouseControlTaskLine): boolean {
    return !line.weighed && taskLinePickedQty(line) + 0.0005 < taskLineSalesOrderedQty(line);
  }

  markOf(line: WarehouseControlTaskLine): LineMark | undefined {
    return this.marks()[line.id];
  }

  setMark(line: WarehouseControlTaskLine, mark: LineMark): void {
    this.marks.update((current) => {
      const next = { ...current };
      if (next[line.id] === mark) delete next[line.id];
      else next[line.id] = mark;
      return next;
    });
  }

  markTaskOk(task: WarehouseControlTask): void {
    this.marks.update((current) => {
      const next = { ...current };
      for (const line of task.lines ?? []) {
        if (!next[line.id]) next[line.id] = 'ok';
      }
      return next;
    });
  }

  setNote(task: WarehouseControlTask, event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.notes.update((current) => ({ ...current, [task.id]: value }));
  }

  taskHasIssue(task: WarehouseControlTask): boolean {
    return this.tasksWithIssues().some((item) => item.id === task.id);
  }

  close(): void {
    this.dialogRef.close(undefined);
  }

  /** Todo coincide: la tarima queda verificada y armada. */
  approve(): void {
    if (this.acting() || !this.allChecked() || this.issueCount() > 0) return;
    if (this.hasBackorder()) {
      this.approveWithShortage();
      return;
    }
    this.acting.set(true);
    this.service.corroborate(this.job.id).subscribe({
      next: () => {
        this.acting.set(false);
        this.dialogRef.close('verified');
      },
      error: (err) => {
        this.acting.set(false);
        this.toast.error(err?.error?.message || 'No se pudo verificar la tarima');
      },
    });
  }

  /** Con faltante: lo que no había pasa a una orden nueva relacionada (Creada hasta que haya inventario). */
  private approveWithShortage(): void {
    const date = this.backorderDate();
    if (!date) {
      this.toast.error('Elige la fecha de entrega de la orden por faltante.');
      return;
    }
    const seen = new Set<string>();
    const shortages = this.shortLines()
      .filter((line) => {
        const id = line.sales_order_detail_id!;
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .map((line) => ({ sales_order_detail_id: line.sales_order_detail_id!, move_all: this.isMoveAll(line) }));
    this.acting.set(true);
    this.service.corroborateWithShortage(this.job.id, { shortages, backorder_date: date }).subscribe({
      next: (result) => {
        this.acting.set(false);
        if (result.backorder) {
          this.toast.success(
            result.originalCancelled
              ? `Todo pasó a ${result.backorder.folio}; ${this.job.folio} se canceló.`
              : `Verificada. El faltante quedó en ${result.backorder.folio}.`,
          );
        }
        this.dialogRef.close('verified');
      },
      error: (err) => {
        this.acting.set(false);
        this.toast.error(err?.error?.message || 'No se pudo verificar la tarima');
      },
    });
  }

  /** Regresa a cada almacén con algo marcado sus productos y la nota. */
  sendBack(): void {
    const tasks = this.tasksWithIssues();
    if (this.acting() || !tasks.length) return;
    this.acting.set(true);
    const requests = tasks.map((task) =>
      this.service.returnTask(this.job.id, task.id, {
        notes: this.notes()[task.id]?.trim() || undefined,
        lines: (task.lines ?? [])
          .filter((line) => (this.marks()[line.id] ?? 'ok') !== 'ok')
          .map((line) => ({ id: line.id, issue: this.marks()[line.id] as VerifyIssue })),
      }),
    );
    forkJoin(requests).subscribe({
      next: () => {
        this.acting.set(false);
        this.dialogRef.close('returned');
      },
      error: (err) => {
        this.acting.set(false);
        this.toast.error(err?.error?.message || 'No se pudo regresar al almacén');
      },
    });
  }

  private kindRank(task: WarehouseControlTask): number {
    const kind = task.warehouse?.storage_kind;
    return kind === 'cold' ? 0 : kind === 'dry' ? 1 : 2;
  }

  private fmt(value: number): string {
    return new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 }).format(value || 0);
  }
}

/** Fecha local «AAAA-MM-DD». */
function isoLocal(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function todayIso(): string {
  return isoLocal(new Date());
}

/** Mañana (si cae en domingo, el lunes). */
function tomorrowIso(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  if (date.getDay() === 0) date.setDate(date.getDate() + 1);
  return isoLocal(date);
}
