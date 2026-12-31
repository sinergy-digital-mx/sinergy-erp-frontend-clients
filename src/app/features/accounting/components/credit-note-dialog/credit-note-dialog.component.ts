import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { catchError, concatMap, debounceTime, from, Observable, of, Subject, switchMap } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { StampingEnvironmentService } from '../../../settings/services/stamping-environment.service';
import {
  CREDIT_NOTE_REASONS,
  CreditableInvoice,
  CreditableInvoiceDetail,
  CreditableProduct,
  CreditNoteReason,
  PRICE_REASONS,
} from '../../models/credit-note.model';
import { CreditNoteService } from '../../services/credit-note.service';
import {
  CreditNoteDraft,
  CreditNoteDraftLine,
  draftEffect,
  draftLineError,
  draftLineTotal,
  needsApproval,
} from '../../utils/credit-note.util';

export interface CreditNoteDialogData {
  /** Factura ya elegida; si falta, primero se busca. */
  invoiceId?: string;
  /** Solo facturas de este cliente. */
  customerId?: number | string;
  /** Lo que Almacén confirmó en el retorno: ya viene lleno. */
  fromReturn?: boolean;
}

/** Abre la nota de crédito. Avisa true si algo cambió. */
export function openCreditNoteDialog(dialog: MatDialog, data: CreditNoteDialogData): Observable<boolean | undefined> {
  return dialog
    .open<CreditNoteDialogComponent, CreditNoteDialogData, boolean>(CreditNoteDialogComponent, {
      data,
      autoFocus: false,
      disableClose: true,
    })
    .afterClosed();
}

/** Nota de crédito: factura → productos → motivo. El importe y los impuestos salen de la factura. */
@Component({
  selector: 'app-credit-note-dialog',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './credit-note-dialog.component.html',
  styleUrl: './credit-note-dialog.component.scss',
})
export class CreditNoteDialogComponent {
  readonly data = inject<CreditNoteDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<CreditNoteDialogComponent, boolean>);
  private readonly api = inject(CreditNoteService);
  private readonly toast = inject(ToastService);
  private readonly stamping = inject(StampingEnvironmentService);

  readonly environment = this.stamping.environment;
  readonly reasons = CREDIT_NOTE_REASONS;

  readonly invoices = signal<CreditableInvoice[] | null>(null);
  readonly searched = signal('');
  private readonly search$ = new Subject<string>();

  readonly detail = signal<CreditableInvoiceDetail | null>(null);
  readonly loading = signal(false);
  readonly draft = signal<CreditNoteDraft>(new Map<number, CreditNoteDraftLine>());
  readonly reason = signal<CreditNoteReason | ''>('');
  readonly notes = signal('');
  readonly productSearch = signal('');
  readonly saving = signal(false);
  readonly error = signal('');
  /** Ya guardada pero sin timbrar: solo queda reintentar. */
  readonly pendingStamp = signal<string[]>([]);
  private changed = false;

  readonly fromReturn = computed(() => !!this.data.fromReturn && !!this.detail()?.returned);
  /** Todo se encontró en la factura: solo se revisa. */
  readonly locked = computed(() => (this.fromReturn() && !this.detail()!.returned!.unmatched) || this.pendingStamp().length > 0);
  readonly byPrice = computed(() => !!this.reason() && PRICE_REASONS.includes(this.reason() as CreditNoteReason));
  readonly orderFolios = computed(() => this.detail()?.orders.map((order) => order.folio).join(', ') ?? '');
  readonly products = computed(() => {
    const concepts = this.detail()?.concepts ?? [];
    if (this.locked()) return concepts.filter((item) => this.draft().has(item.index));
    const term = plain(this.productSearch());
    return term ? concepts.filter((item) => plain(item.description).includes(term) || this.draft().has(item.index)) : concepts;
  });
  readonly effect = computed(() => {
    const detail = this.detail();
    return detail ? draftEffect(detail, this.draft()) : null;
  });
  readonly approval = computed(() => {
    const detail = this.detail();
    return !!detail && needsApproval(detail, this.effect()?.total ?? 0, this.fromReturn());
  });
  /** Qué falta para poder continuar. */
  readonly block = computed(() => {
    const detail = this.detail();
    if (!detail) return 'Elige la factura.';
    if (!this.draft().size) return 'Marca los productos.';
    if (!this.reason()) return 'Elige el motivo.';
    for (const [index, line] of this.draft()) {
      const product = detail.concepts.find((item) => item.index === index);
      if (product && draftLineError(product, line)) return `Revisa ${product.description}.`;
    }
    if (this.reason() === 'other' && !this.notes().trim()) return 'Escribe el motivo.';
    if ((this.effect()?.total ?? 0) > detail.available + 0.05) return 'Pasa de lo disponible en la factura.';
    return '';
  });

  constructor() {
    void this.stamping.load();
    if (this.data.invoiceId) {
      this.open(this.data.invoiceId);
      return;
    }
    this.search$
      .pipe(
        debounceTime(300),
        switchMap((search) => {
          this.searched.set(search.trim());
          if (!this.data.customerId && search.trim().length < 2) return of(null);
          return this.api.invoices({ customer_id: this.data.customerId, search: search.trim() }).pipe(
            catchError((error) => {
              this.error.set(resolveHttpErrorMessage(error, 'No se pudieron buscar las facturas'));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((rows) => this.invoices.set(rows));
    this.search$.next('');
  }

  onSearch(value: string): void {
    this.error.set('');
    this.search$.next(value);
  }

  open(invoiceId: string): void {
    this.loading.set(true);
    this.error.set('');
    this.api.invoice(invoiceId).subscribe({
      next: (detail) => {
        this.loading.set(false);
        this.detail.set(detail);
        if (!this.data.fromReturn || !detail.returned) return;
        this.draft.set(new Map(detail.returned.lines.map((line) => [line.concept, { quantity: line.quantity, price: null }])));
        this.reason.set(detail.returned.reason === 'damaged' ? 'damaged' : 'not_received');
      },
      error: (error) => {
        this.loading.set(false);
        this.error.set(resolveHttpErrorMessage(error, 'No se pudo abrir la factura'));
      },
    });
  }

  back(): void {
    this.detail.set(null);
    this.draft.set(new Map());
    this.reason.set('');
    this.notes.set('');
    this.productSearch.set('');
    this.error.set('');
  }

  setReason(value: CreditNoteReason): void {
    const wasPrice = this.byPrice();
    this.reason.set(value);
    if (wasPrice === this.byPrice()) return;
    // Cambia entre cantidad y precio: se limpia el precio capturado.
    this.draft.update(
      (draft) => new Map([...draft].map(([index, line]) => [index, { ...line, price: this.byPrice() ? Number.NaN : null }])),
    );
  }

  toggle(product: CreditableProduct): void {
    this.draft.update((draft) => {
      const next = new Map(draft);
      if (!next.delete(product.index)) {
        next.set(product.index, { quantity: product.remaining_quantity, price: this.byPrice() ? Number.NaN : null });
      }
      return next;
    });
  }

  set(product: CreditableProduct, change: Partial<CreditNoteDraftLine>): void {
    this.draft.update((draft) => {
      const next = new Map(draft);
      const line = next.get(product.index);
      if (line) next.set(product.index, { ...line, ...change });
      return next;
    });
  }

  number(value: string): number {
    return value.trim() === '' ? Number.NaN : Number(value);
  }

  shown(value: number | null | undefined): number | string {
    return value == null || Number.isNaN(value) ? '' : value;
  }

  lineError(product: CreditableProduct): string {
    const line = this.draft().get(product.index);
    if (!line || (line.price != null && Number.isNaN(line.price))) return '';
    return draftLineError(product, line);
  }

  lineTotal(product: CreditableProduct): number {
    const line = this.draft().get(product.index);
    return line ? draftLineTotal(product, line) : 0;
  }

  submit(): void {
    if (this.saving()) return;
    if (this.pendingStamp().length) {
      this.stamp(this.pendingStamp());
      return;
    }
    const detail = this.detail();
    if (!detail || this.block()) return;
    this.saving.set(true);
    this.error.set('');
    this.api
      .create({
        invoice_id: detail.id,
        from_return: this.fromReturn() || undefined,
        reason: this.reason() as CreditNoteReason,
        notes: this.notes().trim() || undefined,
        lines: [...this.draft()].map(([concept, line]) => ({
          concept,
          quantity: line.quantity,
          ...(line.price == null ? {} : { unit_price: line.price }),
        })),
      })
      .subscribe({
        next: (created) => {
          this.changed = true;
          if (created.some((row) => row.status === 'approval')) {
            this.toast.success('Quedó en espera de autorización.');
            this.ref.close(true);
            return;
          }
          this.stamp(created.map((row) => row.id));
        },
        error: (error) => {
          this.saving.set(false);
          this.error.set(resolveHttpErrorMessage(error, 'No se pudo guardar la nota'));
        },
      });
  }

  private stamp(ids: string[]): void {
    this.saving.set(true);
    this.error.set('');
    this.pendingStamp.set(ids);
    const folios: string[] = [];
    from(ids)
      .pipe(concatMap((id) => this.api.stamp(id)))
      .subscribe({
        next: (note) => {
          folios.push(note.folio);
          this.pendingStamp.update((list) => list.slice(1));
        },
        error: (error) => {
          this.saving.set(false);
          this.error.set(
            `${resolveHttpErrorMessage(error, 'No se pudo timbrar')} La nota quedó guardada: puedes reintentar aquí o después desde la lista.`,
          );
        },
        complete: () => {
          this.toast.success(folios.length > 1 ? `Notas ${folios.join(' y ')} timbradas.` : `Nota ${folios[0]} timbrada.`);
          this.ref.close(true);
        },
      });
  }

  close(): void {
    this.ref.close(this.changed);
  }
}

function plain(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}
