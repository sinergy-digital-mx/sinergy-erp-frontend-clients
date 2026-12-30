/**
 * Quién ve cada acción de la orden; basta con un permiso de la lista.
 * Debe coincidir con `sales-order-permissions.ts` del backend, que es quien bloquea.
 */
const SELL = ['sales_orders:write', 'sales_orders:Create', 'sales_orders:Update'];
const CASHIER = ['PosShift:Create', 'PosShift:Update'];
const DELIVERY = [...SELL, 'Shipping:Update', 'Planner:Update'];

export const ORDER_ACCESS = {
  sell: SELL,
  operate: [...DELIVERY, 'WarehouseControl:Update'],
  shipping: [...DELIVERY, 'Shipping:Create', 'POS:ReturnToSales', ...CASHIER],
  notes: [...DELIVERY, 'WarehouseControl:Update', 'Accounting:ManageReceivables', ...CASHIER],
  collection: [...SELL, 'POS:ReturnToSales', ...CASHIER],
  cancel: [...SELL, 'sales_orders:delete', 'sales_orders:reject'],
  registerPayment: [...SELL, 'Payment:Crear', 'Accounting:ManageReceivables', ...CASHIER],
  deletePayment: ['Payment:Eliminar', 'sales_orders:delete'],
  stampAdvance: ['electronic_invoices:Stamp', ...SELL],
} as const;

export type OrderAction = keyof typeof ORDER_ACCESS;

export function canOrderAction(
  auth: { hasPermission(permission: string): boolean },
  action: OrderAction,
): boolean {
  return ORDER_ACCESS[action].some((permission) => auth.hasPermission(permission));
}
