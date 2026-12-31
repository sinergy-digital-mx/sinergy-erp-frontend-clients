import type { AccountingTabId } from './accounting-view-query.util';

export type AccountingSectionId = 'collections' | 'cashier' | 'payables';

export interface AccountingSection {
  id: AccountingSectionId;
  label: string;
  tabs: AccountingTabId[];
}

/** Cobranza y pagos: tres trabajos distintos, cada uno con sus pestañas. */
export const ACCOUNTING_SECTIONS: readonly AccountingSection[] = [
  { id: 'collections', label: 'Cobranza', tabs: ['receivable', 'apply-payments', 'remissions', 'credit-notes', 'complements'] },
  { id: 'cashier', label: 'Caja', tabs: ['pos', 'pos-collections', 'global-invoices', 'average-cost'] },
  { id: 'payables', label: 'Proveedores', tabs: ['payable'] },
];

const STORAGE_KEY = 'sinergy.accounting.section';

export function sectionOfTab(tab: AccountingTabId): AccountingSectionId {
  return ACCOUNTING_SECTIONS.find((section) => section.tabs.includes(tab))!.id;
}

/** Secciones del usuario. Una sesión anterior a estos permisos no trae ninguno: se muestran todas y el servidor decide. */
export function allowedSections(can: (section: AccountingSectionId) => boolean): AccountingSection[] {
  const allowed = ACCOUNTING_SECTIONS.filter((section) => can(section.id));
  return allowed.length ? allowed : [...ACCOUNTING_SECTIONS];
}

export function rememberSection(section: AccountingSectionId): void {
  try {
    localStorage.setItem(STORAGE_KEY, section);
  } catch {
    // Sin almacenamiento: abre en la primera sección.
  }
}

export function lastSection(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
