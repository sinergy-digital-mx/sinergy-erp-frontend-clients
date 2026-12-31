import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { catchError, of, Subject, switchMap } from 'rxjs';
import { ListPagerComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { parseApiDateTime } from '../../../../core/utils/api-datetime.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { PdfOpening } from '../../../../core/utils/pdf-opening.util';
import { ELECTRONIC_INVOICING_PERMISSIONS } from '../../../sales-orders/config/electronic-invoicing-permissions.config';
import { CreditNote, CreditNoteList, creditNoteReasonLabel, CreditNoteRequest, CreditNoteReturn } from '../../models/credit-note.model';
import { AccountingService } from '../../services/accounting.service';
import { CreditNoteService } from '../../services/credit-note.service';
import { openCreditNoteDialog } from '../credit-note-dialog/credit-note-dialog.component';
import { openCreditNoteReview } from '../credit-note-review-dialog/credit-note-review-dialog.component';
import { openInvoicePdfViewer } from '../invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';

/** Notas de crédito: arriba lo que falta por timbrar o autorizar, abajo las timbradas. También va en la ficha del cliente. */
@Component({
  selector: 'app-credit-notes',
  standalone: true,
  imports: [ListPagerComponent, DatePipe, DecimalPipe, StatStripComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './credit-notes.component.html',
  styleUrl: './credit-notes.component.scss',
})
export class CreditNotesComponent {
  /** En la ficha del cliente: solo las suyas. */
  readonly customerId = input<number | string | null>(null);
  /** La lista cambió (la ficha vuelve a leer sus órdenes). */
  readonly changed = output<void>();

  private readonly api = inject(CreditNoteService);
  private readonly accounting = inject(AccountingService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly load$ = new Subject<void>();

  readonly opening = new PdfOpening();
  readonly canStamp = inject(AuthService).hasPermission(ELECTRONIC_INVOICING_PERMISSIONS.stamp);
  readonly search = signal('');
  readonly page = signal(1);
  readonly limit = signal(25);
  readonly data = signal<CreditNoteList | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly reasonLabel = creditNoteReasonLabel;
  /** Las altas llegan en UTC; la fecha de timbrado ya viene en hora local. */
  readonly day = parseApiDateTime;

  readonly pendingCount = computed(() => (this.data()?.returns.length ?? 0) + (this.data()?.requests.length ?? 0));
  readonly stats = computed<StatStripItem[]>(() => {
    const data = this.data();
    if (!data) return [];
    const ready = data.requests.filter((row) => row.status === 'ready');
    const approval = data.requests.filter((row) => row.status === 'approval');
    const sum = (rows: Array<{ amount: number; currency: string }>) =>
      money(rows.filter((row) => row.currency !== 'USD').reduce((total, row) => total + row.amount, 0));
    return [
      { key: 'stamp', label: 'Por timbrar', count: data.returns.length + ready.length, meta: sum([...data.returns, ...ready]), tone: data.returns.length + ready.length ? 'late' : 'default', clickable: false },
      { key: 'approval', label: 'Por autorizar', count: approval.length, meta: sum(approval), clickable: false },
      { key: 'month', label: 'Timbradas este mes', count: data.month.count, meta: money(data.month.amount), clickable: false },
      { key: 'favor', label: 'Saldo a favor de clientes', amount: data.credit_balance.map((row) => money(row.amount) + (row.currency === 'USD' ? ' USD' : '')).join(' · ') || money(0), clickable: false },
    ];
  });

  constructor() {
    this.load$
      .pipe(
        switchMap(() => {
          this.loading.set(true);
          this.error.set('');
          return this.api
            .list({ customer_id: this.customerId() ?? undefined, search: this.search().trim() || undefined, page: this.page(), limit: this.limit() })
            .pipe(
              catchError((error) => {
                this.error.set(resolveHttpErrorMessage(error, 'No se pudieron cargar las notas de crédito'));
                return of(null);
              }),
            );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.loading.set(false);
        if (result) this.data.set(result);
      });
    effect(() => {
      this.customerId();
      this.search();
      this.page();
      this.limit();
      untracked(() => this.load$.next());
    });
  }

  private timer: ReturnType<typeof setTimeout> | null = null;
  onSearch(value: string): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.page.set(1);
      this.search.set(value);
    }, 300);
  }

  create(): void {
    this.reloadAfter(openCreditNoteDialog(this.dialog, { customerId: this.customerId() ?? undefined }));
  }

  openReturn(row: CreditNoteReturn): void {
    if (!this.canStamp) return;
    this.reloadAfter(openCreditNoteDialog(this.dialog, { invoiceId: row.invoice_id, fromReturn: true }));
  }

  review(note: CreditNoteRequest | CreditNote): void {
    this.reloadAfter(openCreditNoteReview(this.dialog, { note, canStamp: this.canStamp }));
  }

  openPdf(row: CreditNote): void {
    this.opening.run(row.id, this.accounting.getElectronicInvoicePdfUrl(row.id)).subscribe({
      next: (url) => openInvoicePdfViewer(this.dialog, url, `Nota de crédito ${row.folio}`, `${row.folio} - ${row.customer}.pdf`),
      error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo abrir la nota')),
    });
  }

  requestStatus(row: CreditNoteRequest): { text: string; tone: string } {
    if (row.status === 'approval') return { text: 'Por autorizar', tone: 'warn' };
    return row.status === 'ready' ? { text: 'Lista para timbrar', tone: 'info' } : { text: 'No autorizada', tone: 'bad' };
  }

  noteStatus(row: CreditNote): { text: string; tone: string } {
    if (row.state === 'cancelled') return { text: 'Cancelada', tone: 'bad' };
    if (row.state === 'cancelling') return { text: 'Cancelando', tone: 'warn' };
    return row.demo ? { text: 'Demo', tone: 'neutral' } : { text: 'Vigente', tone: 'good' };
  }

  reason(row: CreditNote): string {
    return row.reason_text ?? creditNoteReasonLabel(row.reason_code);
  }

  /** Cómo quedó el dinero. */
  result(row: CreditNote): string {
    if (row.state === 'cancelled') return '—';
    if (row.in_favor > 0 && row.applied > 0) return `Bajó su deuda y ${money(row.in_favor)} a favor`;
    return row.in_favor > 0 ? 'A su favor' : 'Bajó su deuda';
  }

  private reloadAfter(closed: ReturnType<typeof openCreditNoteDialog>): void {
    closed.subscribe((updated) => {
      if (!updated) return;
      this.load$.next();
      this.changed.emit();
    });
  }
}

function money(value: number): string {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);
}
