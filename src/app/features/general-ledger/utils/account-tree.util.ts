import type { AccountType, LedgerAccount } from '../models/general-ledger.model';

export interface AccountRow {
  account: LedgerAccount;
  depth: number;
  /** Subcuentas directas. */
  children: number;
  expanded: boolean;
}

/** auto: abiertos los grupos y cerradas las listas de clientes y proveedores. */
export type AccountFold = 'auto' | 'open' | 'closed';

const normalize = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * Catálogo como lista con sangría. Los grupos abren solos; las cuentas con subcuentas de clientes
 * o proveedores (pueden ser cientos) quedan cerradas hasta que se abren. Al buscar salen las que
 * coinciden junto con sus cuentas superiores. Con `root` solo sale esa cuenta principal, abierta.
 * `toggled` son las que el usuario abrió o cerró a mano, al revés de lo que dice `fold`.
 */
export function accountRows(
  accounts: LedgerAccount[],
  options: { search: string; type: AccountType | ''; root?: string; fold?: AccountFold; toggled: ReadonlySet<string> },
): AccountRow[] {
  const children = new Map<string | null, LedgerAccount[]>();
  const byId = new Map(accounts.map((account) => [account.id, account]));
  for (const account of accounts) {
    const parent = account.parent_id && byId.has(account.parent_id) ? account.parent_id : null;
    const list = children.get(parent);
    if (list) list.push(account);
    else children.set(parent, [account]);
  }

  const search = normalize(options.search.trim());
  let visible: Set<string> | null = null;
  if (search) {
    visible = new Set();
    for (const account of accounts) {
      if (!normalize(`${account.code} ${account.name} ${account.sat_code ?? ''}`).includes(search)) continue;
      let current: LedgerAccount | undefined = account;
      while (current && !visible.has(current.id)) {
        visible.add(current.id);
        current = current.parent_id ? byId.get(current.parent_id) : undefined;
      }
    }
  }

  const rows: AccountRow[] = [];
  const visit = (parent: string | null, depth: number): void => {
    for (const account of children.get(parent) ?? []) {
      if (options.root && !depth && account.id !== options.root) continue;
      if (options.type && account.type !== options.type) continue;
      if (visible && !visible.has(account.id)) continue;
      const own = children.get(account.id) ?? [];
      const fold = options.fold ?? 'auto';
      const openByDefault =
        fold === 'open' || (fold === 'auto' && (account.id === options.root || !own.some((child) => child.party_type)));
      const expanded = !!own.length && (!!visible || openByDefault !== options.toggled.has(account.id));
      rows.push({ account, depth, children: own.length, expanded });
      if (expanded) visit(account.id, depth + 1);
    }
  };
  visit(null, 0);
  return rows;
}
