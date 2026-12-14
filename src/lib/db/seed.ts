import crypto from "crypto";
import {
  DatabaseState,
  ExcelImportBatch,
  InvoiceStatus,
  Subscriber,
} from "@/types/domain";
import { buildOfficialReconciliationReport } from "@/lib/excel/parser";
import { computeDueDate, getDakarTodayISO } from "@/lib/dates";

function computeInitialStatus(
  expectedAmountXof: number,
  paidAmountXof: number,
  dueDate: string,
  todayISO: string,
  isNotApplicable: boolean
): InvoiceStatus {
  if (isNotApplicable) return "not_applicable";
  if (expectedAmountXof === 0 || paidAmountXof >= expectedAmountXof) return "paid";
  if (paidAmountXof > 0) return "partial";
  return dueDate < todayISO ? "overdue" : "unpaid";
}

/**
 * Pré-remplit la base de données initiale avec les 15 abonnés et leur historique
 * dès le premier démarrage afin que l'application soit immédiatement autonome
 * sans aucune importation Excel manuelle requise.
 */
export function populateInitialSeedData(
  baseState: DatabaseState,
  todayISO: string = getDakarTodayISO()
): DatabaseState {
  const report = buildOfficialReconciliationReport(todayISO);
  const now = new Date().toISOString();
  const adminId = baseState.admin_users[0]?.id ?? "admin-singleton-1";

  const subscriberByNumber = new Map<number, Subscriber>();

  for (const row of report.subscribers) {
    const plan =
      baseState.subscription_plans.find(
        (p) =>
          p.monthly_price_xof === row.monthly_rate_xof &&
          ((row.subscription_type === "Maison" && p.category === "maison") ||
            (row.subscription_type === "Routeur partagé" &&
              p.category === "routeur_partage"))
      ) ||
      baseState.subscription_plans.find(
        (p) => p.monthly_price_xof === row.monthly_rate_xof
      );

    const startNote =
      row.start_date_suivi && row.start_date_suivi !== row.start_date_abonnes
        ? `Date historique Suivi Mensuel : ${row.start_date_suivi}.`
        : "";

    const subId = crypto.randomUUID();
    const sub: Subscriber = {
      id: subId,
      subscriber_number: row.subscriber_number,
      full_name: row.full_name,
      phone: "",
      plan_id: plan?.id ?? null,
      subscription_type: row.subscription_type,
      monthly_rate_xof: row.monthly_rate_xof,
      start_date: row.start_date_abonnes,
      billing_day: row.billing_day,
      address: "",
      wan_ip: row.wan_ip,
      router_equipment: row.router_equipment,
      status: row.status,
      network_note:
        "État physique Starlink géré manuellement sur l'installation réseau.",
      notes: startNote,
      archived_at: null,
      created_at: now,
      updated_at: now,
    };
    baseState.subscribers.push(sub);
    subscriberByNumber.set(row.subscriber_number, sub);

    baseState.subscriptions.push({
      id: crypto.randomUUID(),
      subscriber_id: subId,
      plan_id: plan?.id ?? null,
      monthly_rate_xof: row.monthly_rate_xof,
      effective_from: row.start_date_abonnes,
      effective_to: null,
      billing_day: row.billing_day,
      status: row.status === "suspended" ? "suspended" : "active",
      change_reason: "Initialisation de la base de données intégrée",
      created_at: now,
    });

    if (row.status === "suspended") {
      baseState.suspension_history.push({
        id: crypto.randomUUID(),
        subscriber_id: subId,
        action: "suspend",
        reason: "Statut Suspendu repris lors de l'initialisation",
        effective_date: now,
        network_action_note:
          "Vérifier manuellement l'état physique sur l'installation Starlink.",
        performed_by: adminId,
        created_at: now,
      });
    }
  }

  for (const cell of report.monthly_cells) {
    const sub = subscriberByNumber.get(cell.subscriber_number);
    if (!sub) continue;

    const activeSub = baseState.subscriptions.find(
      (s) => s.subscriber_id === sub.id && s.effective_to === null
    );
    const dueDate = computeDueDate(cell.billing_month, sub.billing_day);
    const isNA = cell.normalized_status === "not_applicable";
    const status = computeInitialStatus(
      cell.expected_amount_xof,
      cell.paid_amount_xof,
      dueDate,
      todayISO,
      isNA
    );

    baseState.monthly_invoices.push({
      id: crypto.randomUUID(),
      subscriber_id: sub.id,
      subscription_id: activeSub?.id ?? null,
      billing_month: cell.billing_month,
      due_date: dueDate,
      expected_amount_xof: cell.expected_amount_xof,
      paid_amount_xof: cell.paid_amount_xof,
      balance_xof: Math.max(cell.expected_amount_xof - cell.paid_amount_xof, 0),
      status,
      source: "excel_import",
      excel_original_status: cell.raw_status || "(vide)",
      is_historical_import: true,
      notes:
        status === "paid"
          ? "Historique initial — statut Payé (date exacte et moyen inconnus)."
          : "",
      created_at: now,
      updated_at: now,
    });
  }

  const batch: ExcelImportBatch = {
    id: crypto.randomUUID(),
    file_name: report.file_name,
    raw_snapshot: {
      ...report.raw_snapshot,
      subscribers: report.subscribers,
      summary_rows: report.summary_rows,
      totals: report.totals,
    },
    reconciliation_report: report,
    status: "validated",
    validated_at: now,
    validated_by: adminId,
    created_at: now,
  };
  baseState.excel_import_batches.push(batch);

  baseState.audit_logs.push({
    id: crypto.randomUUID(),
    entity_type: "system",
    entity_id: batch.id,
    action: "auto_seed",
    summary: `Base de données initialisée automatiquement avec ${baseState.subscribers.length} abonnés et ${baseState.monthly_invoices.length} mensualités historiques.`,
    before_data: null,
    after_data: null,
    actor_id: adminId,
    created_at: now,
  });

  return baseState;
}
