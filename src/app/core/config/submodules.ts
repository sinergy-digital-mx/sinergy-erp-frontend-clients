/**
 * Submódulos: funciones hijas de un módulo que se prenden o apagan por organización
 * (Synergy ERP Admin → módulos). No tienen permisos propios; la sesión trae los prendidos en `features`.
 */
export const SUBMODULES = {
  /** Sobre pedido (hijo de Productos): casilla, etiqueta, OV aparte al vender, aviso a Compras y lista. */
  specialOrders: 'special_orders',
  /** Tamaños (hijo de Productos): venta por tamaño (pestaña Tamaños y selector en el punto de venta). */
  productSizes: 'product_sizes',
  /** Flete (hijo de Productos): listas de flete por piezas; en el punto de venta el vendedor decide si se cobra. */
  productFreight: 'product_freight',
  /** Pestaña POS en Editar usuario (hijo de Usuarios). Apagado en inmobiliarias. */
  userPos: 'user_pos',
  /** Pestaña Gerente (usuarios a cargo) en Editar usuario (hijo de Usuarios). */
  userManager: 'user_manager',
  /** Pestaña Sucursales asignadas en Editar usuario (hijo de Usuarios). */
  userBranches: 'user_branches',
  /** Función "Es chofer" (licencia y RFC para carta porte) en Editar usuario (hijo de Usuarios). */
  userDriver: 'user_driver',
  /** Vender sin inventario (hijo de Punto de venta): el POS no revisa existencias y el menú oculta Almacén. */
  posNoInventory: 'pos_no_inventory',
  /** Venta directa (hijo de Punto de venta): sin caja ni cortes; Registrar venta cobra en efectivo e imprime. */
  posDirectSale: 'pos_direct_sale',
  /** Cobro de créditos (hijo de Punto de venta): en Caja, un solo pago para varias órdenes a crédito. */
  posCreditPayments: 'pos_credit_payments',
  /** Catálogo en cuadrícula (hijo de Punto de venta): el POS abre en tarjetas con foto en lugar de lista. */
  posCatalogCards: 'pos_catalog_cards',
  /** Botones de categoría (hijo de Punto de venta): fila deslizable de categorías arriba del catálogo. */
  posCategoryChips: 'pos_category_chips',
  /** IVA 0% en POS (hijo de Punto de venta): el precio de lista es el final; no se suma IVA. */
  posZeroIva: 'pos_zero_iva',
  /** Anticipos (hijo de Cotizaciones): además, cada razón social debe tener "Permitir factura de anticipo". */
  advancePayments: 'advance_payments',
  /** Listas por razón social (hijo de Productos): cada lista es de una razón; al vender solo salen las suyas. */
  priceListsByFiscal: 'price_lists_by_fiscal',
  /** Listas por sucursal (hijo de Productos): una lista puede ser de una sucursal; en su POS sale primero. */
  priceListsByBranch: 'price_lists_by_branch',
  /** Asistente IA (hijo de Configuración): chat central que consulta y prepara acciones del ERP. */
  aiAssistant: 'ai_assistant',
  /** Asistente de accesos (hijo de Roles y Permisos): IA que consulta y cambia roles. Solo administradores, con contraseña. */
  accessAssistant: 'access_assistant',
} as const;
