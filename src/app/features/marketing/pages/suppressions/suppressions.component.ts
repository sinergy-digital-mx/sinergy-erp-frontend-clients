import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { ListPagerComponent, PageChange } from '../../../../core/components/list-page';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { SuppressionDialogComponent } from '../../components/suppression-dialog/suppression-dialog.component';
import { MARKETING_PERMISSIONS } from '../../config/permissions.config';
import type { Page, Suppression } from '../../models/bulk-email.model';
import { BulkEmailService } from '../../services/bulk-email.service';
import { SUPPRESSION_REASONS, stamp } from '../../utils/bulk-email-format.util';

/** Correos que ya no reciben campañas. */
@Component({
  selector: 'app-email-suppressions',
  imports: [ListPagerComponent, SearchComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './suppressions.component.html',
  styleUrl: '../campaigns/campaigns.component.scss',
})
export class SuppressionsComponent {
  private readonly api = inject(BulkEmailService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  readonly canEdit = inject(AuthService).hasPermission(MARKETING_PERMISSIONS.send);

  readonly reasons = SUPPRESSION_REASONS;
  readonly stamp = stamp;
  readonly search = signal('');
  readonly page = signal(1);
  readonly limit = signal(50);
  readonly result = signal<Page<Suppression> | null>(null);
  readonly loading = signal(false);
  readonly failed = signal(false);

  private request?: Subscription;

  constructor() {
    this.load();
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.failed.set(false);
    this.request = this.api.suppressions({ page: this.page(), limit: this.limit(), search: this.search() }).subscribe({
      next: (result) => {
        this.result.set(result);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.failed.set(!this.result());
        this.showError(error, 'No se pudo cargar la lista de bajas');
      },
    });
  }

  filter(value: string | null): void {
    this.search.set(value?.trim() ?? '');
    this.page.set(1);
    this.load();
  }

  goTo(change: PageChange): void {
    this.limit.set(change.limit);
    this.page.set(change.page);
    this.load();
  }

  /** Quien pidió la baja o se quejó solo puede volver por su cuenta. */
  removable(row: Suppression): boolean {
    return this.canEdit && (row.reason === 'manual' || row.reason === 'bounced');
  }

  add(): void {
    this.dialog
      .open(SuppressionDialogComponent, { width: '480px', maxWidth: '95vw', autoFocus: false })
      .afterClosed()
      .subscribe((added) => added && this.load());
  }

  remove(row: Suppression): void {
    this.dialog
      .open(AlertDialogComponent, {
        width: '420px',
        maxWidth: '92vw',
        data: { type: 'warning', title: 'Quitar de la lista', message: `${row.email} volverá a recibir campañas.`, text_accept: 'Quitar', text_cancel: 'Volver' },
      })
      .afterClosed()
      .subscribe((accepted) => {
        if (!accepted) return;
        this.api.removeSuppression(row.id).subscribe({
          next: () => this.load(),
          error: (error) => this.showError(error, 'No se pudo quitar'),
        });
      });
  }

  private showError(error: unknown, fallback: string): void {
    this.toast.error(resolveHttpErrorMessage(error, fallback));
  }
}
