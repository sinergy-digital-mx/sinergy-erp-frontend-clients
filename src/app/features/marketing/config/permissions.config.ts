export const MARKETING_PERMISSIONS = {
  viewMenu: 'bulk_emails:ViewMenu',
  read: 'bulk_emails:Read',
  /** Crear y editar borradores. */
  create: 'bulk_emails:Create',
  /** Enviar, programar, detener y cancelar. */
  send: 'bulk_emails:Send',
  configure: 'bulk_emails:Configure',
} as const;

export type MarketingPermission = (typeof MARKETING_PERMISSIONS)[keyof typeof MARKETING_PERMISSIONS];
