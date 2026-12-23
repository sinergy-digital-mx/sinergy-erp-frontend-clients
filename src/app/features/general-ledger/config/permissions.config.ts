export const GENERAL_LEDGER_PERMISSIONS = {
  viewMenu: 'general_ledger:ViewMenu',
  read: 'general_ledger:Read',
  /** Generar, capturar y editar borradores. */
  create: 'general_ledger:Create',
  /** Contabilizar, cancelar y cerrar meses. */
  post: 'general_ledger:Post',
  configure: 'general_ledger:Configure',
} as const;
