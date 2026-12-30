export type EntryType = 'journal' | 'income' | 'expense';
export type EntryStatus = 'draft' | 'posted' | 'cancelled';
export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'cost' | 'expense';
export type StatementSection =
  | 'revenue'
  | 'returns'
  | 'cost'
  | 'operating_expenses'
  | 'financial_income'
  | 'financial_expenses'
  | 'other_income'
  | 'other_expenses'
  | 'income_tax';
export type RuleKey =
  | 'sales'
  | 'credit_notes'
  | 'cost_of_sales'
  | 'purchases'
  | 'collections'
  | 'vendor_payments'
  | 'cash_outflows';
export type Grouping = 'document' | 'day' | 'week' | 'month' | 'due_date' | 'payment';
export type CostMethod = 'purchases' | 'inventory';
export type PartyAccounts = 'individual' | 'single';

export interface LedgerFiscal {
  id: string;
  razon_social: string;
  rfc: string;
  /** Clave del SAT, por ejemplo 601. */
  fiscal_regime?: string | null;
}

export interface LedgerRule {
  key: RuleKey;
  enabled: boolean;
  entry_type: EntryType;
  grouping: Grouping;
  detail: 'document' | 'summary';
  concept: string;
}

export interface LedgerSettings {
  fiscal_configuration_id: string;
  cost_method: CostMethod;
  numbering: 'month' | 'year';
  customer_accounts: PartyAccounts;
  vendor_accounts: PartyAccounts;
  /** Concepto → id de la cuenta. */
  accounts: Record<string, string>;
  rules: LedgerRule[];
  /** Prepara los borradores cada noche. */
  auto_generate: boolean;
}

export interface LedgerSettingsResponse {
  settings: LedgerSettings | null;
  groupings: Record<RuleKey, Grouping[]>;
}

export interface LedgerAccount {
  id: string;
  parent_id: string | null;
  code: string;
  name: string;
  type: AccountType;
  nature: 'debit' | 'credit';
  statement_section: StatementSection | null;
  sat_code: string | null;
  is_postable: boolean;
  is_active: boolean;
  party_type: 'customer' | 'vendor' | null;
}

export type LedgerAccountInput = Omit<LedgerAccount, 'id' | 'party_type'>;

export interface LedgerEntry {
  id: string;
  fiscal_configuration_id: string;
  type: EntryType;
  number: number | null;
  date: string;
  period: string;
  concept: string;
  status: EntryStatus;
  /** `vat_settlement` = la que salda el IVA del mes, creada desde el cierre. */
  rule_key: RuleKey | 'vat_settlement' | null;
  is_edited: boolean;
  total_debit: number;
  total_credit: number;
  document_count: number;
  repeat_monthly: boolean;
  repeated_from: string | null;
}

export interface LedgerEntryLine {
  line_number: number;
  account_id: string;
  account_code: string;
  account_name: string;
  reference: string | null;
  description: string | null;
  debit: number;
  credit: number;
  billing_branch_id: string | null;
  branch: string | null;
}

export interface LedgerEntryDocument {
  id: string;
  source_type: string;
  source_id: string;
  date: string;
  folio: string | null;
  invoice_folio: string | null;
  uuid: string | null;
  rfc: string | null;
  name: string | null;
  total: number;
}

export interface LedgerEntryDetail extends LedgerEntry {
  cancel_reason: string | null;
  created_by_name: string | null;
  posted_by_name: string | null;
  posted_at: string | null;
  lines: LedgerEntryLine[];
  documents: LedgerEntryDocument[];
}

export interface EntryStat {
  type: EntryType;
  status: EntryStatus;
  count: number;
  amount: number;
}

export interface EntriesPage {
  data: LedgerEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  period_closed: boolean;
  stats: EntryStat[];
}

export interface EntriesQuery {
  period: string;
  type?: EntryType | '';
  status?: EntryStatus | '';
  search?: string;
  page?: number;
  limit?: number;
}

export interface EntryInput {
  type: EntryType;
  date: string;
  concept: string;
  lines: Array<{
    account_id: string;
    reference: string | null;
    description: string | null;
    debit: number;
    credit: number;
    billing_branch_id: string | null;
  }>;
}

export interface PendingRule {
  key: RuleKey;
  documents: number;
  total: number;
  entries: number;
}

export interface PendingIssue {
  rule: RuleKey;
  folio: string;
  date: string;
  reason: string;
}

export interface PendingSummary {
  rules: PendingRule[];
  issues: PendingIssue[];
}

export interface StatementLine {
  key: string;
  kind: 'section' | 'account' | 'subtotal';
  label: string;
  code?: string;
  account_id?: string;
  months: number[];
}

export interface StatementMonth {
  period: string;
  drafts: number;
  posted: number;
  closed: boolean;
}

export interface IncomeStatement {
  year: number;
  lines: StatementLine[];
  previous_year: StatementLine[];
  months: StatementMonth[];
}

export interface AccountMovement {
  entry_id: string;
  date: string;
  type: EntryType;
  number: number | null;
  status: EntryStatus;
  concept: string;
  account_code: string;
  account_name: string;
  reference: string | null;
  description: string | null;
  debit: number;
  credit: number;
  /** Saldo de la cuenta después del movimiento. */
  balance: number;
}

export interface AccountMovements {
  account: { id: string; code: string; name: string; nature: 'debit' | 'credit' };
  total: number;
  opening: number;
  debit: number;
  credit: number;
  closing: number;
  data: AccountMovement[];
}

export type ReportQuery = {
  year: number;
  from_month: number;
  to_month: number;
  /** '1' = suma también los borradores. */
  drafts: string;
};

export interface TrialBalanceRow {
  /** null = renglón calculado, sin cuenta en el catálogo. */
  account_id: string | null;
  code: string;
  name: string;
  type: AccountType;
  nature: 'debit' | 'credit';
  level: number;
  has_children: boolean;
  opening: number;
  debit: number;
  credit: number;
  closing: number;
}

export interface TrialBalance {
  rows: TrialBalanceRow[];
  debit: number;
  credit: number;
  debit_balance: number;
  credit_balance: number;
  /** Borradores hasta ese mes. */
  drafts: number;
}

export interface BalanceSheetGroup {
  key: string;
  label: string;
  total: number;
  lines: Array<{ account_id: string | null; code: string; name: string; level: number; amount: number }>;
}

export interface BalanceSheet {
  assets: number;
  liabilities: number;
  equity: number;
  groups: BalanceSheetGroup[];
  drafts: number;
}

export interface VatSummary {
  year: number;
  /** Diferencia positiva = a cargo; negativa = a favor. */
  months: Array<{ period: string; collected: number; paid: number; difference: number }>;
  accounts: { collected: string; paid: string };
  drafts: number;
}

export type FilingKind = 'monthly_taxes' | 'diot' | 'catalog' | 'trial_balance' | 'annual';
export type SatFileKind = 'catalog' | 'trial_balance' | 'diot';
export type ClosingCheckKey =
  | 'received'
  | 'pending'
  | 'issues'
  | 'drafts'
  | 'balanced'
  | 'sat_codes'
  | 'diot'
  | 'vat_vendor'
  | 'closed';

export interface ClosingCheck {
  key: ClosingCheckKey;
  ok: boolean;
  count?: number;
  amount?: number;
  details?: string[];
}

export interface TaxProfile {
  /** null = el contador todavía no lo da. */
  profit_coefficient: number | null;
  tax_losses: number;
  vat_credit: number;
}

export interface Filing {
  filed_on: string;
  reference: string | null;
  amount: number | null;
}

export interface Obligation {
  kind: FilingKind;
  due_on: string;
  filing: Filing | null;
}

export interface DiotVendor {
  rfc: string;
  name: string;
  /** 02 bienes, 03 servicios profesionales, 06 renta, 85 otros, 87 global. */
  operation: string;
  documents: number;
  base_16: number;
  base_8: number;
  base_0: number;
  exempt: number;
  vat_16: number;
  vat_8: number;
  vat_withheld: number;
}

export interface ClosingSummary {
  period: string;
  closed: boolean;
  drafts: number;
  /** Ya existe la póliza que salda el IVA del mes. */
  vat_settled: boolean;
  checks: ClosingCheck[];
  taxes: {
    profile: TaxProfile;
    vat: { collected: number; paid: number; credit_used: number; payable: number; credit_left: number };
    income: number;
    /** false = el régimen usa otro cálculo. */
    income_tax_supported: boolean;
    income_tax: {
      income: number;
      coefficient: number;
      losses: number;
      previous_payments: number;
      profit: number;
      base: number;
      tax: number;
      payable: number;
    } | null;
    withholdings: Array<{ name: string; amount: number }>;
    total: number;
  };
  diot: { vendors: DiotVendor[]; issues: number };
  obligations: Obligation[];
}

export interface ExpensePreview {
  file: string;
  error: string | null;
  cfdi: {
    uuid: string;
    date: string;
    folio: string;
    rfc: string;
    name: string;
    description: string;
    payment_method: string;
    total: number;
    vat: number;
    vat_withheld: number;
    income_tax_withheld: number;
    expense: number;
    tax_detail: { operation: string };
  } | null;
  account_id: string | null;
  is_vendor: boolean;
  /** Solo en las que vienen del SAT: el día que se pagó, si ya se sabe. */
  paid_on?: string | null;
}

export interface ExpenseChoice {
  uuid: string;
  account_id: string;
  paid_with: 'bank' | 'cash';
  paid_on: string;
  operation: string;
}

/** Por qué pide el SAT las pólizas. AF y FC llevan número de orden; DE y CO, de trámite. */
export type EntriesRequestType = 'AF' | 'FC' | 'DE' | 'CO';

export type ReceivedState = 'pending' | 'purchase' | 'recorded' | 'dismissed' | 'other' | 'cancelled';

export interface ReceivedInvoice {
  uuid: string;
  /** I factura, E nota de crédito, P complemento de pago, T traslado. */
  type: string;
  date: string;
  folio: string | null;
  rfc: string;
  name: string;
  description: string | null;
  payment_method: string | null;
  currency: string;
  total: number;
  state: ReceivedState;
  entry_id: string | null;
}

export interface SatConnection {
  rfc_expires_on: string;
  since: string;
  updated_to: string | null;
  auto_draft: boolean;
  /** rejected: el SAT no aceptó la e.firma y la búsqueda está detenida. */
  status: 'active' | 'rejected';
  last_sync_at: string | null;
  last_error: string | null;
  waiting: number;
  failed: Array<{ id: string; from_date: string; to_date: string; message: string | null }>;
}

export interface ReceivedPage {
  connection: SatConnection | null;
  invoices: ReceivedInvoice[];
}

export interface SatConnectionInput {
  certificate: File;
  private_key: File;
  password: string;
  since: string;
  auto_draft: boolean;
}

export interface LedgerBank {
  id: string;
  name: string;
  bank_name: string;
  account_number: string;
  /** Vacía = la cuenta de bancos de la configuración. */
  ledger_account_id: string | null;
  last_date: string | null;
}

/** matched: tiene póliza · registered: el cobro o pago existe y le falta su póliza · missing: no está en el sistema. */
export type BankMovementState = 'matched' | 'registered' | 'missing';

export interface BankMovement {
  id: string;
  import_id: string;
  date: string;
  description: string;
  reference: string | null;
  /** Positivo = depósito; negativo = retiro. */
  amount: number;
  balance: number | null;
  state: BankMovementState;
  match_kind: 'auto' | 'manual' | 'none' | null;
  entry: { id: string; type: EntryType; number: number | null; status: EntryStatus; concept: string } | null;
  payment: { kind: 'collection' | 'vendor_payment'; name: string; folio: string } | null;
}

export interface BankEntryOption {
  id: string;
  type: EntryType;
  number: number | null;
  status: EntryStatus;
  date: string;
  concept: string;
  amount: number;
  /** Lo que falta por ver en el banco. */
  pending: number;
}

export interface BankMonth {
  movements: BankMovement[];
  not_in_bank: BankEntryOption[];
  bank_balance: number | null;
  ledger_balance: number;
  loaded_to: string | null;
}

export interface StatementImport {
  import_id: string | null;
  read: number;
  added: number;
  repeated: number;
  from: string;
  to: string;
  broken: number;
}

export type PayableBucket = 'late_7' | 'late_14' | 'late_21' | 'late_more' | 'soon' | 'later' | 'no_date';

export interface PayableItem {
  id: string;
  kind: 'purchase' | 'invoice';
  folio: string;
  invoice_folio: string | null;
  uuid: string | null;
  payment_method: string | null;
  date: string;
  due_date: string | null;
  currency: string;
  total: number;
  paid: number;
  pending: number;
  bucket: PayableBucket;
  days_late: number;
}

export interface PayableVendor {
  key: string;
  vendor_id: string | null;
  name: string;
  rfc: string | null;
  pending: number;
  pending_usd: number;
  overdue: number;
  buckets: Record<PayableBucket, number>;
  ledger_balance: number | null;
  items: PayableItem[];
}

export interface Payables {
  today: string;
  vendors: PayableVendor[];
  summary: {
    pending: number;
    pending_usd: number;
    overdue: number;
    buckets: Record<PayableBucket, number>;
    cash_invoices: { count: number; total: number; late: number };
  };
}

/** ok: está · missing: falta · none: no hace falta · unknown: primero hay que tener la factura. */
export type SupportState = 'ok' | 'missing' | 'none' | 'unknown';

export interface RefundRow {
  entry_id: string;
  type: EntryType;
  number: number | null;
  status: EntryStatus;
  date: string;
  concept: string;
  name: string;
  rfc: string | null;
  paid: number;
  vat: number;
  invoice: SupportState;
  complement: SupportState;
  receipt: SupportState;
  complete: boolean;
  invoices: Array<{ uuid: string; folio: string | null; payment_method: string | null }>;
  invoices_needed: number;
  files: Array<{ id: string; file_name: string }>;
}

export interface SupportUpload {
  file: string;
  result: 'invoice' | 'complement' | 'credit_note' | 'receipt' | 'unmatched' | 'error';
  detail: string;
}

export interface EntryFile {
  id: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  created_at: string;
}

export interface SatTypeTotal {
  type: 'I' | 'E' | 'P';
  count: number;
  total: number;
  foreign: number;
  cancelled: number;
}

export interface SatSummary {
  issued: SatTypeTotal[];
  received: SatTypeTotal[];
}
