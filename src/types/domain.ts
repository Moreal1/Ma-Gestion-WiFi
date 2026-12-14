export type SubscriberStatus = "active" | "suspended" | "cancelled" | "archived";

export type SubscriptionType = "Maison" | "Routeur partagé" | "Autre";

export type InvoiceStatus = "paid" | "unpaid" | "partial" | "overdue" | "not_applicable";

export type PaymentMethod =
  | "wave"
  | "orange_money"
  | "cash"
  | "bank_transfer"
  | "other"
  | "unknown";

export type ExpenseCategory = "starlink" | "materiel" | "maintenance" | "autre";

export interface Expense {
  id: string;
  label: string;
  category: ExpenseCategory;
  billing_month: string | null; // YYYY-MM si charge mensuelle (ex: Starlink), null si investissement ponctuel
  expense_date: string; // YYYY-MM-DD
  quantity: number;
  unit_price_xof: number;
  total_amount_xof: number;
  notes: string;
  created_at: string;
}

export interface ExtraRevenue {
  id: string;
  label: string;
  category: "installation" | "autre";
  revenue_date: string; // YYYY-MM-DD
  quantity: number;
  unit_price_xof: number;
  total_amount_xof: number;
  notes: string;
  created_at: string;
}

export interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  created_at: string;
}

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  category: "maison" | "routeur_partage" | "autre";
  monthly_price_xof: number;
  description: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Subscriber {
  id: string;
  subscriber_number: number;
  full_name: string;
  phone: string;
  plan_id: string | null;
  subscription_type: SubscriptionType;
  monthly_rate_xof: number;
  start_date: string; // YYYY-MM-DD
  billing_day: number; // 1..31
  address: string;
  wan_ip: string;
  router_equipment: string;
  status: SubscriberStatus;
  network_note: string;
  notes: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionRecord {
  id: string;
  subscriber_id: string;
  plan_id: string | null;
  monthly_rate_xof: number;
  effective_from: string; // YYYY-MM-DD
  effective_to: string | null;
  billing_day: number;
  status: "active" | "suspended" | "ended";
  change_reason: string;
  created_at: string;
}

export interface MonthlyInvoice {
  id: string;
  subscriber_id: string;
  subscription_id: string | null;
  billing_month: string; // YYYY-MM
  due_date: string; // YYYY-MM-DD
  expected_amount_xof: number;
  paid_amount_xof: number;
  balance_xof: number;
  status: InvoiceStatus;
  source: "system" | "excel_import";
  excel_original_status: string | null;
  is_historical_import: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  receipt_number: string;
  idempotency_key: string;
  subscriber_id: string;
  amount_xof: number;
  payment_method: PaymentMethod;
  reference: string;
  payment_date: string | null; // ISO timestamp or null if unknown (historical)
  is_historical_import: boolean;
  synced_from_offline: boolean;
  offline_created_at: string | null;
  notes: string;
  recorded_by: string | null;
  created_at: string;
}

export interface PaymentAllocation {
  id: string;
  payment_id: string;
  invoice_id: string;
  amount_xof: number;
  created_at: string;
}

export interface SuspensionHistory {
  id: string;
  subscriber_id: string;
  action: "suspend" | "reactivate" | "cancel";
  reason: string;
  effective_date: string;
  network_action_note: string;
  performed_by: string | null;
  created_at: string;
}

export interface AuditLog {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  summary: string;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  actor_id: string | null;
  created_at: string;
}

export interface ExcelSubscriberRow {
  subscriber_number: number;
  full_name: string;
  subscription_type: SubscriptionType;
  start_date_abonnes: string; // YYYY-MM-DD
  start_date_suivi: string | null; // YYYY-MM-DD
  billing_day: number;
  monthly_rate_xof: number;
  status: SubscriberStatus;
  wan_ip: string;
  router_equipment: string;
}

export interface ExcelMonthlyCell {
  subscriber_number: number;
  subscriber_name: string;
  billing_month: string; // YYYY-MM
  raw_status: string; // "Payé" | "Non payé" | "En retard" | "N/A" | ""
  normalized_status: InvoiceStatus;
  expected_amount_xof: number;
  paid_amount_xof: number;
}

export interface ExcelSummaryRow {
  month_label: string;
  billing_month: string;
  expected_xof: number;
  collected_xof: number;
  remaining_xof: number;
  recovery_rate: number;
}

export interface ExcelDiscrepancy {
  id: string;
  severity: "warning" | "error" | "info";
  category:
    | "total_mismatch"
    | "formula_missing"
    | "start_date_mismatch"
    | "blank_cell"
    | "status_mismatch";
  subscriber_name?: string;
  billing_month?: string;
  title: string;
  description: string;
  suivi_value?: string | number;
  resume_value?: string | number;
  recommendation: string;
}

export interface ExcelReconciliationReport {
  file_name: string;
  analyzed_at: string;
  subscribers: ExcelSubscriberRow[];
  monthly_cells: ExcelMonthlyCell[];
  summary_rows: ExcelSummaryRow[];
  totals: {
    suivi_expected_xof: number;
    suivi_paid_xof: number;
    suivi_remaining_xof: number;
    resume_expected_xof: number;
    resume_paid_xof: number;
    resume_remaining_xof: number;
    recomputed_expected_xof: number;
    recomputed_paid_xof: number;
    recomputed_remaining_xof: number;
    difference_expected_xof: number;
    difference_remaining_xof: number;
  };
  discrepancies: ExcelDiscrepancy[];
  raw_snapshot: {
    abonnes_count: number;
    suivi_rows_count: number;
    resume_rows_count: number;
    months_covered: string[];
  };
}

export interface ExcelImportBatch {
  id: string;
  file_name: string;
  raw_snapshot: Record<string, unknown>;
  reconciliation_report: ExcelReconciliationReport;
  status: "pending_review" | "validated" | "rejected";
  validated_at: string | null;
  validated_by: string | null;
  created_at: string;
}

export interface DatabaseState {
  admin_users: AdminUser[];
  subscription_plans: SubscriptionPlan[];
  subscribers: Subscriber[];
  subscriptions: SubscriptionRecord[];
  monthly_invoices: MonthlyInvoice[];
  payments: Payment[];
  payment_allocations: PaymentAllocation[];
  suspension_history: SuspensionHistory[];
  audit_logs: AuditLog[];
  excel_import_batches: ExcelImportBatch[];
  expenses?: Expense[];
  expenses_seeded?: boolean;
  extra_revenues?: ExtraRevenue[];
  extra_revenues_seeded?: boolean;
}

export interface OfflineQueuedPayment {
  idempotency_key: string;
  subscriber_id: string;
  subscriber_name: string;
  amount_xof: number;
  payment_method: PaymentMethod;
  reference: string;
  notes: string;
  allocations: Array<{
    invoice_id: string;
    billing_month: string;
    amount_xof: number;
  }>;
  offline_created_at: string;
  sync_status: "pending" | "syncing" | "error";
  last_error?: string;
}
