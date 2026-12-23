import type {
  AccountType,
  EntryStatus,
  EntryType,
  Grouping,
  RuleKey,
  StatementSection,
} from '../models/general-ledger.model';

export const ENTRY_TYPES: Record<EntryType, string> = { income: 'Ingresos', expense: 'Egresos', journal: 'Diario' };

export const ENTRY_STATUSES: Record<EntryStatus, { label: string; tone: string }> = {
  draft: { label: 'Borrador', tone: 'warn' },
  posted: { label: 'Contabilizada', tone: 'good' },
  cancelled: { label: 'Cancelada', tone: 'neutral' },
};

export const RULES: Record<RuleKey, { label: string; help: string }> = {
  sales: { label: 'Ventas', help: 'Órdenes cobradas o a crédito. Carga al cliente y abona ventas e IVA por cobrar.' },
  credit_notes: { label: 'Notas de crédito', help: 'Notas de crédito timbradas. Bajan la venta y el saldo del cliente.' },
  cost_of_sales: { label: 'Costo de ventas', help: 'Saca del inventario lo que costó cada venta.' },
  purchases: { label: 'Compras', help: 'Compras recibidas. Reconoce lo que se debe al proveedor y el IVA por acreditar.' },
  collections: { label: 'Cobranza', help: 'Pagos y anticipos de clientes. Pasa el IVA de por cobrar a cobrado.' },
  vendor_payments: { label: 'Pagos a proveedores', help: 'Baja lo que se debe y pasa el IVA a acreditable pagado.' },
  cash_outflows: { label: 'Salidas de caja', help: 'Gastos y vales que salieron de la caja.' },
};

export const GROUPINGS: Record<Grouping, string> = {
  document: 'Una por documento',
  day: 'Una por día',
  week: 'Una por semana',
  month: 'Una por mes',
  due_date: 'Una por fecha de vencimiento',
  payment: 'Una por pago al proveedor',
};

export const ACCOUNT_TYPES: Record<AccountType, string> = {
  asset: 'Activo',
  liability: 'Pasivo',
  equity: 'Capital',
  income: 'Ingreso',
  cost: 'Costo',
  expense: 'Gasto',
};

export const STATEMENT_SECTIONS: Record<StatementSection, string> = {
  revenue: 'Ventas',
  returns: 'Devoluciones y descuentos',
  cost: 'Costo de ventas',
  operating_expenses: 'Gastos de operación',
  financial_income: 'Productos financieros',
  financial_expenses: 'Gastos financieros',
  other_income: 'Otros ingresos',
  other_expenses: 'Otros gastos',
  income_tax: 'Impuestos a la utilidad',
};

/** Cuentas que usan las reglas, en el orden en que se configuran. */
export const CONCEPT_GROUPS: Array<{ title: string; concepts: Array<[string, string]> }> = [
  {
    title: 'Dinero',
    concepts: [
      ['cash', 'Efectivo'],
      ['bank_transfer', 'Transferencias'],
      ['bank_card', 'Tarjetas'],
      ['bank_check', 'Cheques'],
    ],
  },
  {
    title: 'Ventas y clientes',
    concepts: [
      ['customers', 'Clientes'],
      ['customer_advances', 'Anticipos de clientes'],
      ['sales_16', 'Ventas 16%'],
      ['sales_8', 'Ventas 8%'],
      ['sales_0', 'Ventas 0%'],
      ['sales_returns', 'Notas de crédito'],
    ],
  },
  {
    title: 'Compras y proveedores',
    concepts: [
      ['vendors', 'Proveedores'],
      ['purchases_16', 'Compras 16%'],
      ['purchases_8', 'Compras 8%'],
      ['purchases_0', 'Compras 0%'],
      ['import_costs', 'Gastos de importación'],
      ['import_payables', 'Acreedores de importación'],
      ['inventory', 'Inventario'],
      ['cost_of_sales', 'Costo de ventas'],
    ],
  },
  {
    title: 'Impuestos',
    concepts: [
      ['output_vat_pending', 'IVA por cobrar'],
      ['output_vat_collected', 'IVA cobrado'],
      ['input_vat_pending', 'IVA por acreditar'],
      ['input_vat_paid', 'IVA acreditable pagado'],
      ['output_ieps_pending', 'IEPS por cobrar'],
      ['output_ieps_collected', 'IEPS cobrado'],
      ['input_ieps_pending', 'IEPS por acreditar'],
      ['input_ieps_paid', 'IEPS acreditable pagado'],
    ],
  },
  {
    title: 'Caja y diferencias',
    concepts: [
      ['cash_expense', 'Gastos de caja'],
      ['cash_voucher', 'Vales de caja'],
      ['exchange_gain', 'Utilidad cambiaria'],
      ['exchange_loss', 'Pérdida cambiaria'],
      ['rounding', 'Redondeo'],
    ],
  },
];
