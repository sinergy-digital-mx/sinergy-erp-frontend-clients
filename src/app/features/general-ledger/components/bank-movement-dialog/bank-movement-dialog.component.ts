import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { Observable, Subscription } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { ENTRY_TYPES } from '../../config/labels.config';
import type { BankEntryOption, BankMovement } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import type { LedgerContextService } from '../../services/ledger-context.service';
import { formatDay, formatMoney, sum } from '../../utils/ledger-format.util';

/** Liga un movimiento del banco con su póliza o crea el borrador que le falta. Cierra con true si guardó. */
@Component({
  selector: 'app-bank-movement-dialog',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './bank-movement-dialog.component.html',
  styleUrl: './bank-movement-dialog.component.scss',
})
export class BankMovementDialogComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly toast = inject(ToastService);
  readonly ref = inject(MatDialogRef<BankMovementDialogComponent, boolean>);
  readonly data = inject<{ context: LedgerContextService; movements: BankMovement[] }>(MAT_DIALOG_DATA);

  readonly X = X;
  readonly types = ENTRY_TYPES;
  readonly formatDay = formatDay;
  readonly formatMoney = formatMoney;
  readonly abs = Math.abs;
  readonly movements = this.data.movements;
  readonly single = this.movements.length === 1 ? this.movements[0] : null;
  readonly total = sum(this.movements.map((row) => row.amount));
  readonly tab = signal<'link' | 'create'>(this.single ? 'link' : 'create');
  readonly options = signal<BankEntryOption[] | null>(null);
  readonly accountId = signal('');
  readonly concept = signal(this.single?.description ?? '');
  readonly busy = signal(false);

  /** Primero lo más usado para lo que solo tiene el banco: comisiones e impuestos. */
  readonly groups = computed(() => {
    const accounts = this.data.context.postable();
    const own = (match: string[]) => accounts.filter((account) => !account.party_type && match.includes(account.type));
    const party = (type: string) => accounts.filter((account) => account.party_type === type);
    return [
      { label: 'Gastos', accounts: own(['expense', 'cost']) },
      { label: 'Ingresos', accounts: own(['income']) },
      { label: 'Lo que se debe', accounts: own(['liability']) },
      { label: 'Lo que se tiene', accounts: own(['asset']) },
      { label: 'Capital', accounts: own(['equity']) },
      { label: 'Clientes', accounts: party('customer') },
      { label: 'Proveedores', accounts: party('vendor') },
    ].filter((group) => group.accounts.length);
  });
  readonly hasExact = computed(() => (this.options() ?? []).some((option) => this.isExact(option)));
  private request?: Subscription;
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.ref.addPanelClass('acc-modal-panel');
    if (this.single) this.find('');
  }

  isExact(option: BankEntryOption): boolean {
    return Math.abs(option.pending - (this.single?.amount ?? 0)) < 0.005;
  }

  search(text: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.find(text.trim()), 300);
  }

  link(option: BankEntryOption): void {
    this.save(this.api.linkMovement(this.data.context.fiscalId(), this.single!.id, option.id), 'No se pudo ligar', () =>
      this.toast.success('Listo, ya tiene su póliza'),
    );
  }

  create(): void {
    if (!this.accountId()) return;
    const ids = this.movements.map((row) => row.id);
    const request = this.api.createBankEntries(this.data.context.fiscalId(), ids, this.accountId(), this.concept().trim());
    this.save(request, 'No se pudo crear la póliza', () =>
      this.toast.success(ids.length === 1 ? 'Póliza en borrador creada' : `${ids.length} pólizas en borrador creadas`),
    );
  }

  private find(search: string): void {
    this.request?.unsubscribe();
    this.request = this.api.bankOptions(this.data.context.fiscalId(), this.single!.id, search).subscribe({
      next: (options) => this.options.set(options),
      error: (error) => {
        this.options.set([]);
        this.data.context.showError(error, 'No se pudieron buscar las pólizas');
      },
    });
  }

  private save(request: Observable<unknown>, fallback: string, done: () => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: () => {
        done();
        this.ref.close(true);
      },
      error: (error) => {
        this.busy.set(false);
        this.data.context.showError(error, fallback);
      },
    });
  }
}
