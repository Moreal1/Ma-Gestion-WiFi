import crypto from "crypto";
import {
  DatabaseState,
  ExcelImportBatch,
  Expense,
  ExtraRevenue,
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
 * Construit les frais initiaux réels :
 * - Abonnement Starlink : 60 000 FCFA en janvier 2026, puis 30 000 FCFA/mois depuis février 2026
 * - Investissements matériel & équipements : total 588 000 FCFA
 */
export function buildInitialExpenses(): Expense[] {
  const now = new Date().toISOString();
  const list: Expense[] = [];

  // 1. Abonnements mensuels Starlink (Janvier 2026 = 60 000, Fév à Déc 2026 = 30 000/mois)
  const starlinkMonths: Array<{ month: string; amount: number; label: string }> = [
    { month: "2026-01", amount: 60000, label: "Abonnement Starlink — Janvier 2026" },
    { month: "2026-02", amount: 30000, label: "Abonnement Starlink — Février 2026" },
    { month: "2026-03", amount: 30000, label: "Abonnement Starlink — Mars 2026" },
    { month: "2026-04", amount: 30000, label: "Abonnement Starlink — Avril 2026" },
    { month: "2026-05", amount: 30000, label: "Abonnement Starlink — Mai 2026" },
    { month: "2026-06", amount: 30000, label: "Abonnement Starlink — Juin 2026" },
    { month: "2026-07", amount: 30000, label: "Abonnement Starlink — Juillet 2026" },
    { month: "2026-08", amount: 30000, label: "Abonnement Starlink — Août 2026" },
    { month: "2026-09", amount: 30000, label: "Abonnement Starlink — Septembre 2026" },
    { month: "2026-10", amount: 30000, label: "Abonnement Starlink — Octobre 2026" },
    { month: "2026-11", amount: 30000, label: "Abonnement Starlink — Novembre 2026" },
    { month: "2026-12", amount: 30000, label: "Abonnement Starlink — Décembre 2026" },
  ];

  for (const s of starlinkMonths) {
    list.push({
      id: `exp-starlink-${s.month}`,
      label: s.label,
      category: "starlink",
      billing_month: s.month,
      expense_date: `${s.month}-01`,
      quantity: 1,
      unit_price_xof: s.amount,
      total_amount_xof: s.amount,
      notes:
        s.month === "2026-01"
          ? "Tarif mensuel Starlink janvier 2026 (60 000 FCFA)"
          : "Tarif mensuel Starlink (30 000 FCFA/mois depuis février 2026)",
      created_at: now,
    });
  }

  // 2. Investissements matériel et équipements réseau (total : 588 000 FCFA)
  const hardware: Array<{
    id: string;
    label: string;
    quantity: number;
    unitPrice: number;
    total: number;
    notes: string;
  }> = [
    {
      id: "exp-hw-kit-starlink",
      label: "Kit Starlink",
      quantity: 1,
      unitPrice: 305000,
      total: 305000,
      notes: "Équipement principal Starlink",
    },
    {
      id: "exp-hw-routeurs",
      label: "Routeurs WiFi (12 unités)",
      quantity: 12,
      unitPrice: 10000,
      total: 120000,
      notes: "12 routeurs à 10 000 FCFA / unité",
    },
    {
      id: "exp-hw-rouleaux-cable",
      label: "Rouleaux de câble réseau (2 rouleaux)",
      quantity: 2,
      unitPrice: 33000,
      total: 66000,
      notes: "2 rouleaux de câble — 66 000 FCFA au total",
    },
    {
      id: "exp-hw-switch-8p",
      label: "Switchs 8 ports manageables (2 unités)",
      quantity: 2,
      unitPrice: 17500,
      total: 35000,
      notes: "2 switchs 8 ports manageables — 35 000 FCFA les deux",
    },
    {
      id: "exp-hw-splitter-poe",
      label: "Splitters PoE (4 unités)",
      quantity: 4,
      unitPrice: 7000,
      total: 28000,
      notes: "4 splitters PoE à 7 000 FCFA / unité",
    },
    {
      id: "exp-hw-switch-4p",
      label: "Switchs 4 ports (3 unités)",
      quantity: 3,
      unitPrice: 5000,
      total: 15000,
      notes: "3 switchs 4 ports à 5 000 FCFA / unité",
    },
    {
      id: "exp-hw-connecteurs",
      label: "Boîtes de connecteurs RJ45 (2 boîtes)",
      quantity: 2,
      unitPrice: 3000,
      total: 6000,
      notes: "2 boîtes de connecteurs à 3 000 FCFA / unité",
    },
    {
      id: "exp-hw-cable-50m",
      label: "Câble réseau 50m",
      quantity: 1,
      unitPrice: 6000,
      total: 6000,
      notes: "Câble 50m — 6 000 FCFA",
    },
    {
      id: "exp-hw-coupleurs",
      label: "Coupleurs RJ45 (4 unités)",
      quantity: 4,
      unitPrice: 1000,
      total: 4000,
      notes: "4 coupleurs à 1 000 FCFA / unité",
    },
    {
      id: "exp-hw-pince",
      label: "Pince à sertir",
      quantity: 1,
      unitPrice: 3000,
      total: 3000,
      notes: "Outillage réseau",
    },
  ];

  for (const hw of hardware) {
    list.push({
      id: hw.id,
      label: hw.label,
      category: "materiel",
      billing_month: null,
      expense_date: "2025-09-01",
      quantity: hw.quantity,
      unit_price_xof: hw.unitPrice,
      total_amount_xof: hw.total,
      notes: hw.notes,
      created_at: now,
    });
  }

  return list;
}

export function ensureExpensesSeeded(state: DatabaseState): boolean {
  if (state.expenses_seeded && Array.isArray(state.expenses)) {
    return false;
  }
  state.expenses = buildInitialExpenses();
  state.expenses_seeded = true;
  return true;
}

/**
 * Frais d'entrée / installation versés au moment de l'abonnement (total : 225 000 FCFA) :
 * - 6 maisons × 20 000 FCFA = 120 000 FCFA
 * - 3 maisons × 25 000 FCFA = 75 000 FCFA
 * - 1 maison × 30 000 FCFA = 30 000 FCFA
 */
export function buildInitialExtraRevenues(): ExtraRevenue[] {
  const now = new Date().toISOString();
  return [
    {
      id: "rev-entry-6x20k",
      label: "Frais d'entrée abonnement — 6 maisons",
      category: "installation",
      revenue_date: "2025-09-01",
      quantity: 6,
      unit_price_xof: 20000,
      total_amount_xof: 120000,
      notes: "6 maisons × 20 000 FCFA versés à l'entrée",
      created_at: now,
    },
    {
      id: "rev-entry-3x25k",
      label: "Frais d'entrée abonnement — 3 maisons",
      category: "installation",
      revenue_date: "2026-01-01",
      quantity: 3,
      unit_price_xof: 25000,
      total_amount_xof: 75000,
      notes: "3 maisons × 25 000 FCFA versés à l'entrée",
      created_at: now,
    },
    {
      id: "rev-entry-1x30k",
      label: "Frais d'entrée abonnement — 1 maison",
      category: "installation",
      revenue_date: "2026-01-01",
      quantity: 1,
      unit_price_xof: 30000,
      total_amount_xof: 30000,
      notes: "1 maison × 30 000 FCFA versé à l'entrée",
      created_at: now,
    },
  ];
}

export function ensureExtraRevenuesSeeded(state: DatabaseState): boolean {
  if (state.extra_revenues_seeded && Array.isArray(state.extra_revenues)) {
    return false;
  }
  state.extra_revenues = buildInitialExtraRevenues();
  state.extra_revenues_seeded = true;
  return true;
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

  ensureExpensesSeeded(baseState);
  ensureExtraRevenuesSeeded(baseState);
  return baseState;
}
