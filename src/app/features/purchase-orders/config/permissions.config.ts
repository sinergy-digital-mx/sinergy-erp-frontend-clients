/**
 * Purchase Orders Module Permissions Catalog
 * 
 * Defines all permissions required for purchase order-related actions.
 * Use these constants throughout the module instead of hardcoded strings.
 */
export const PURCHASE_ORDER_PERMISSIONS = {
  // Module access
  viewMenu: 'purchase_orders:ViewMenu',
  
  // Views
  viewList: 'purchase_orders:Read',
  viewDetail: 'purchase_orders:Read',
  viewStats: 'purchase_orders:ViewStats',
  
  // CRUD operations
  create: 'purchase_orders:Create',
  update: 'purchase_orders:Update',
  delete: 'purchase_orders:Delete',
  
  // Special actions
  export: 'purchase_orders:Export',
  approve: 'purchase_orders:Approve',
  reject: 'purchase_orders:Reject',
  receive: 'purchase_orders:Receive',
  cancel: 'purchase_orders:Cancel',
  correctReceipt: 'purchase_orders:CorrectReceipt',
  /**
   * Entidad distinta de purchase_orders para que el admin de otra organización
   * no lo herede. Ver y editar el costo real.
   */
  viewRealCost: 'purchase_order_real_cost:Read',
  /** También entidad aparte: crear órdenes con IA solo para quien se decida. */
  createWithAi: 'purchase_order_ai:Create',
  
  // Document management
  uploadDocument: 'purchase_orders:UploadDocument',
  deleteDocument: 'purchase_orders:DeleteDocument',
  
  // Bulk operations
  bulkApprove: ['purchase_orders:Approve', 'purchase_orders:Read'],
  bulkCancel: ['purchase_orders:Cancel', 'purchase_orders:Read']
} as const;

/**
 * Helper type for permission values
 */
export type PurchaseOrderPermission = typeof PURCHASE_ORDER_PERMISSIONS[keyof typeof PURCHASE_ORDER_PERMISSIONS];
