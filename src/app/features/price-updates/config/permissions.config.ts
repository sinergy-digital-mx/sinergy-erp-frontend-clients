export const PRICE_UPDATE_PERMISSIONS = {
  viewMenu: 'price_updates:ViewMenu',
  read: 'price_updates:Read',
  update: 'price_updates:Update',
  /** Capturar los costos de Compras (sin ver ni mover precios). */
  costs: 'price_updates:Costs',
  publish: 'price_updates:Publish',
  send: 'price_updates:Send',
} as const;
