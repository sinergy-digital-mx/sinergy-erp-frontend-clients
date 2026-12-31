import { describe, expect, it } from 'vitest';
import type { LedgerAccount } from '../models/general-ledger.model';
import { accountRows } from './account-tree.util';

const account = (id: string, parent_id: string | null, extra: Partial<LedgerAccount> = {}): LedgerAccount => ({
  id,
  parent_id,
  code: id,
  name: id,
  type: 'asset',
  nature: 'debit',
  statement_section: null,
  sat_code: null,
  is_postable: true,
  is_active: true,
  party_type: null,
  ...extra,
});
const accounts = [
  account('105', null, { name: 'Clientes' }),
  account('105-001', '105', { name: 'Clientes nacionales' }),
  account('105-001-0001', '105-001', { name: 'Álvaro Peña', party_type: 'customer' }),
  account('401', null, { type: 'income', name: 'Ventas' }),
];
const ids = (options: Partial<Parameters<typeof accountRows>[1]>) =>
  accountRows(accounts, { search: '', type: '', toggled: new Set(), ...options }).map((row) => row.account.id);

describe('accountRows', () => {
  it('abre los grupos y deja cerradas las subcuentas de clientes', () => {
    expect(ids({})).toEqual(['105', '105-001', '401']);
  });

  it('abre y cierra con un clic', () => {
    expect(ids({ toggled: new Set(['105-001']) })).toEqual(['105', '105-001', '105-001-0001', '401']);
    expect(ids({ toggled: new Set(['105']) })).toEqual(['105', '401']);
  });

  it('busca sin acentos y conserva las cuentas superiores', () => {
    expect(ids({ search: 'alvaro pena' })).toEqual(['105', '105-001', '105-001-0001']);
  });

  it('cierra y abre todas, y respeta lo que se abre a mano después', () => {
    expect(ids({ fold: 'closed' })).toEqual(['105', '401']);
    expect(ids({ fold: 'closed', toggled: new Set(['105']) })).toEqual(['105', '105-001', '401']);
    expect(ids({ fold: 'open' })).toHaveLength(4);
  });

  it('deja una sola cuenta principal', () => {
    expect(ids({ root: '105' })).toEqual(['105', '105-001']);
    expect(ids({ root: '105', search: 'ventas' })).toEqual([]);
  });

  it('filtra por tipo', () => {
    expect(ids({ type: 'income' })).toEqual(['401']);
  });
});
