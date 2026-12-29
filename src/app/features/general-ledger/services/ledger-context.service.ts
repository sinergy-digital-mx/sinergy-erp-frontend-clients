import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../core/utils/http-error-message.util';
import { GENERAL_LEDGER_PERMISSIONS } from '../config/permissions.config';
import type { Grouping, LedgerAccount, LedgerFiscal, LedgerSettings, RuleKey } from '../models/general-ledger.model';
import { currentPeriod } from '../utils/ledger-format.util';
import { GeneralLedgerService } from './general-ledger.service';

const FISCAL_KEY = 'general-ledger:fiscal';

/** Razón social, mes y catálogo que comparten las pestañas de Contabilidad. Vive lo que dura la vista. */
@Injectable()
export class LedgerContextService {
  private readonly api = inject(GeneralLedgerService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly fiscals = signal<LedgerFiscal[]>([]);
  readonly fiscalId = signal('');
  readonly period = signal(currentPeriod());
  /** Los reportes suman también los borradores. */
  readonly drafts = signal(false);
  readonly settings = signal<LedgerSettings | null>(null);
  readonly groupings = signal<Partial<Record<RuleKey, Grouping[]>>>({});
  readonly accounts = signal<LedgerAccount[]>([]);
  /** Cambia cuando el agente de IA guarda algo: las pestañas vuelven a cargar. */
  readonly revision = signal(0);
  readonly state = signal<'loading' | 'ready' | 'not_started' | 'error'>('loading');

  readonly fiscal = computed(() => this.fiscals().find((fiscal) => fiscal.id === this.fiscalId()) ?? null);
  /** Cuentas que pueden recibir movimientos. */
  readonly postable = computed(() => this.accounts().filter((account) => account.is_postable && account.is_active));

  readonly canCreate = this.auth.hasPermission(GENERAL_LEDGER_PERMISSIONS.create);
  readonly canPost = this.auth.hasPermission(GENERAL_LEDGER_PERMISSIONS.post);
  readonly canConfigure = this.auth.hasPermission(GENERAL_LEDGER_PERMISSIONS.configure);

  load(): void {
    this.state.set('loading');
    this.api.fiscals().subscribe({
      next: (fiscals) => {
        this.fiscals.set(fiscals);
        const saved = localStorage.getItem(FISCAL_KEY);
        const initial = fiscals.find((row) => row.id === saved) ?? fiscals[0];
        if (initial) this.selectFiscal(initial.id);
        else this.state.set('error');
      },
      error: (error) => this.fail(error),
    });
  }

  selectFiscal(id: string): void {
    this.fiscalId.set(id);
    localStorage.setItem(FISCAL_KEY, id);
    this.state.set('loading');
    this.settings.set(null);
    this.accounts.set([]);
    this.api.settings(id).subscribe({
      next: ({ settings, groupings }) => {
        if (this.fiscalId() !== id) return;
        this.groupings.set(groupings);
        this.settings.set(settings);
        this.state.set(settings ? 'ready' : 'not_started');
        if (settings) this.loadAccounts();
      },
      error: (error) => this.fiscalId() === id && this.fail(error),
    });
  }

  started(settings: LedgerSettings): void {
    this.settings.set(settings);
    this.state.set('ready');
    this.loadAccounts();
  }

  refresh(): void {
    this.revision.update((value) => value + 1);
  }

  loadAccounts(): void {
    const id = this.fiscalId();
    this.api.accounts(id).subscribe({
      next: (accounts) => this.fiscalId() === id && this.accounts.set(accounts),
      error: (error) => this.showError(error, 'No se pudo cargar el catálogo de cuentas'),
    });
  }

  showError(error: unknown, fallback: string): void {
    this.toast.error(resolveHttpErrorMessage(error, fallback));
  }

  private fail(error: unknown): void {
    this.state.set('error');
    this.showError(error, 'No se pudo abrir la contabilidad');
  }
}
