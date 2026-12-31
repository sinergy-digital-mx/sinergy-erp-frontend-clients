export const ACCOUNTING_PERMISSIONS = {
  viewMenu: 'accounting:ViewMenu',
  read: 'accounting:Read',
  manageReceivables: 'accounting:ManageReceivables',
  viewCollections: 'accounting:ViewCollections',
  viewCashier: 'accounting:ViewCashier',
  viewPayables: 'accounting:ViewPayables',
} as const;

export type AccountingPermission = typeof ACCOUNTING_PERMISSIONS[keyof typeof ACCOUNTING_PERMISSIONS];
