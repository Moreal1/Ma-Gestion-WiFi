import {
  AuditLog,
  DatabaseState,
  ExcelImportBatch,
  ExcelReconciliationReport,
  Expense,
  ExpenseCategory,
  ExtraRevenue,
  InvoiceStatus,
  MonthlyInvoice,
  Payment,
  PaymentAllocation,
  PaymentMethod,
  Subscriber,
  SubscriberStatus,
  SubscriptionPlan,
  SubscriptionRecord,
  SubscriptionType,
  SuspensionHistory,
} from "@/types/domain";
import { generateId, readDatabase, writeDatabase } from "@/lib/db/store";
import {
  addDaysISO,
  addMonths,
  compareBillingMonths,
  computeDueDate,
  formatMonthShort,
  getDakarCurrentMonth,
  getDakarTodayISO,
} from "@/lib/dates";

function appendAudit(
  db: DatabaseState,
  entry: Omit<AuditLog, "id" | "created_at">
): void {
  db.audit_logs.unshift({
    id: generateId(),
    ...entry,
    created_at: new Date().toISOString(),
  });
}

function matchPlanForSubscriber(
  plans: SubscriptionPlan[],
  type: SubscriptionType,
  rateXof: number
): SubscriptionPlan | undefined {
  return (
    plans.find(
      (p) =>
        p.monthly_price_xof === rateXof &&
        ((type === "Maison" && p.category === "maison") ||
          (type === "Routeur partagé" && p.category === "routeur_partage"))
    ) || plans.find((p) => p.monthly_price_xof === rateXof)
  );
}

/**
 * Calcule le statut exact d'une mensualité selon ses montants et sa date d'échéance.
 */
export function computeInvoiceStatus(
  expectedAmountXof: number,
  paidAmountXof: number,
  dueDate: string,
  todayISO: string = getDakarTodayISO(),
  isNotApplicable: boolean = false
): InvoiceStatus {
  if (isNotApplicable) return "not_applicable";
  if (expectedAmountXof === 0) return "paid";
  if (paidAmountXof >= expectedAmountXof) return "paid";
  if (paidAmountXof > 0 && paidAmountXof < expectedAmountXof) return "partial";
  return dueDate < todayISO ? "overdue" : "unpaid";
}

/**
 * Rafraîchit en mémoire les dates d'échéance (règle M+1) et les statuts 'unpaid' <-> 'overdue'.
 */
export function refreshOverdueStatuses(
  invoices: MonthlyInvoice[],
  todayISO: string = getDakarTodayISO(),
  subscribers?: Subscriber[]
): boolean {
  let changed = false;
  const subMap = subscribers ? new Map(subscribers.map((s) => [s.id, s])) : null;

  for (const inv of invoices) {
    if (inv.status === "not_applicable") continue;

    if (subMap) {
      const sub = subMap.get(inv.subscriber_id);
      if (sub) {
        const expectedDue = computeDueDate(inv.billing_month, sub.billing_day);
        if (inv.due_date !== expectedDue) {
          inv.due_date = expectedDue;
          inv.updated_at = new Date().toISOString();
          changed = true;
        }
      }
    }

    const nextStatus = computeInvoiceStatus(
      inv.expected_amount_xof,
      inv.paid_amount_xof,
      inv.due_date,
      todayISO,
      false
    );
    if (inv.status !== nextStatus) {
      inv.status = nextStatus;
      inv.updated_at = new Date().toISOString();
      changed = true;
    }
  }
  return changed;
}

/**
 * Valide et importe définitivement un rapport de rapprochement Excel.
 * - Conserve une copie complète des données brutes d'origine dans excel_import_batches.
 * - Importe les 15 abonnés sans écraser les données existantes par des données fictives.
 * - Importe les mensualités historiques sans inventer de fausses transactions détaillées (moyen/date inconnus).
 */
export async function validateAndImportExcel(
  report: ExcelReconciliationReport,
  adminId: string | null,
  todayISO: string = getDakarTodayISO()
): Promise<{
  batch: ExcelImportBatch;
  importedSubscribers: number;
  importedInvoices: number;
}> {
  const db = await readDatabase();
  const now = new Date().toISOString();

  const batch: ExcelImportBatch = {
    id: generateId(),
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

  let importedSubscribers = 0;
  let importedInvoices = 0;

  const subscriberByNumber = new Map<number, Subscriber>();

  for (const row of report.subscribers) {
    let existing = db.subscribers.find(
      (s) =>
        s.subscriber_number === row.subscriber_number ||
        s.full_name.toLowerCase() === row.full_name.toLowerCase()
    );
    const plan = matchPlanForSubscriber(
      db.subscription_plans,
      row.subscription_type,
      row.monthly_rate_xof
    );

    const startNote =
      row.start_date_suivi && row.start_date_suivi !== row.start_date_abonnes
        ? `Date feuille Suivi Mensuel : ${row.start_date_suivi} (feuille Abonnés : ${row.start_date_abonnes}).`
        : "";

    if (!existing) {
      const subId = generateId();
      existing = {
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
      db.subscribers.push(existing);
      importedSubscribers += 1;

      db.subscriptions.push({
        id: generateId(),
        subscriber_id: subId,
        plan_id: plan?.id ?? null,
        monthly_rate_xof: row.monthly_rate_xof,
        effective_from: row.start_date_abonnes,
        effective_to: null,
        billing_day: row.billing_day,
        status: row.status === "suspended" ? "suspended" : "active",
        change_reason: `Import initial depuis ${report.file_name}`,
        created_at: now,
      });

      if (row.status === "suspended") {
        db.suspension_history.push({
          id: generateId(),
          subscriber_id: subId,
          action: "suspend",
          reason: "Statut Suspendu constaté lors de l'importation Excel initiale",
          effective_date: now,
          network_action_note:
            "Vérifier manuellement l'état physique sur l'installation Starlink.",
          performed_by: adminId,
          created_at: now,
        });
      }
    }

    subscriberByNumber.set(row.subscriber_number, existing);
  }

  // Import des mensualités historiques (uniques par client et par période)
  for (const cell of report.monthly_cells) {
    const sub = subscriberByNumber.get(cell.subscriber_number);
    if (!sub) continue;

    const alreadyExists = db.monthly_invoices.find(
      (inv) =>
        inv.subscriber_id === sub.id && inv.billing_month === cell.billing_month
    );
    if (alreadyExists) continue;

    const activeSubscription = db.subscriptions.find(
      (s) => s.subscriber_id === sub.id && s.effective_to === null
    );
    const dueDate = computeDueDate(cell.billing_month, sub.billing_day);
    const isNA = cell.normalized_status === "not_applicable";
    const status = computeInvoiceStatus(
      cell.expected_amount_xof,
      cell.paid_amount_xof,
      dueDate,
      todayISO,
      isNA
    );

    const note =
      status === "paid"
        ? "Import Excel historique — statut Payé (date exacte et moyen de paiement inconnus)."
        : cell.raw_status === ""
          ? "Import Excel — cellule vide traitée comme échéance non réglée."
          : `Import Excel — statut d'origine : ${cell.raw_status}`;

    db.monthly_invoices.push({
      id: generateId(),
      subscriber_id: sub.id,
      subscription_id: activeSubscription?.id ?? null,
      billing_month: cell.billing_month,
      due_date: dueDate,
      expected_amount_xof: cell.expected_amount_xof,
      paid_amount_xof: cell.paid_amount_xof,
      balance_xof: Math.max(cell.expected_amount_xof - cell.paid_amount_xof, 0),
      status,
      source: "excel_import",
      excel_original_status: cell.raw_status || "(vide)",
      is_historical_import: true,
      notes: note,
      created_at: now,
      updated_at: now,
    });
    importedInvoices += 1;
  }

  db.excel_import_batches.unshift(batch);

  appendAudit(db, {
    entity_type: "excel_import",
    entity_id: batch.id,
    action: "validate_import",
    summary: `Import Excel validé (${report.file_name}) : ${importedSubscribers} abonné(s), ${importedInvoices} mensualité(s), ${report.discrepancies.length} écart(s) documenté(s).`,
    before_data: null,
    after_data: {
      importedSubscribers,
      importedInvoices,
      totals: report.totals,
    },
    actor_id: adminId,
  });

  await writeDatabase(db);
  return { batch, importedSubscribers, importedInvoices };
}

/**
 * Crée un nouvel abonné et génère automatiquement sa mensualité du mois en cours si applicable.
 */
export async function createSubscriber(
  input: {
    full_name: string;
    phone?: string;
    plan_id?: string | null;
    subscription_type: SubscriptionType;
    monthly_rate_xof: number;
    start_date: string;
    billing_day: number;
    address?: string;
    wan_ip?: string;
    router_equipment?: string;
    notes?: string;
  },
  adminId: string | null
): Promise<Subscriber> {
  const db = await readDatabase();
  const now = new Date().toISOString();
  const nextNumber =
    db.subscribers.reduce((max, s) => Math.max(max, s.subscriber_number), 0) + 1;

  const plan =
    (input.plan_id
      ? db.subscription_plans.find((p) => p.id === input.plan_id)
      : undefined) ||
    matchPlanForSubscriber(
      db.subscription_plans,
      input.subscription_type,
      input.monthly_rate_xof
    );

  const subscriber: Subscriber = {
    id: generateId(),
    subscriber_number: nextNumber,
    full_name: input.full_name.trim(),
    phone: (input.phone ?? "").trim(),
    plan_id: plan?.id ?? null,
    subscription_type: input.subscription_type,
    monthly_rate_xof: Math.round(input.monthly_rate_xof),
    start_date: input.start_date,
    billing_day: Math.max(1, Math.min(31, Math.round(input.billing_day))),
    address: (input.address ?? "").trim(),
    wan_ip: (input.wan_ip ?? "").trim(),
    router_equipment: (input.router_equipment ?? "").trim(),
    status: "active",
    network_note:
      "État physique Starlink géré manuellement sur l'installation réseau.",
    notes: (input.notes ?? "").trim(),
    archived_at: null,
    created_at: now,
    updated_at: now,
  };

  db.subscribers.push(subscriber);

  const subRecord: SubscriptionRecord = {
    id: generateId(),
    subscriber_id: subscriber.id,
    plan_id: subscriber.plan_id,
    monthly_rate_xof: subscriber.monthly_rate_xof,
    effective_from: subscriber.start_date,
    effective_to: null,
    billing_day: subscriber.billing_day,
    status: "active",
    change_reason: "Création de l'abonnement",
    created_at: now,
  };
  db.subscriptions.push(subRecord);

  // Génère la mensualité du mois de démarrage si <= mois courant
  const startMonth = subscriber.start_date.slice(0, 7);
  const currentMonth = getDakarCurrentMonth();
  const todayISO = getDakarTodayISO();
  const targetMonth = startMonth <= currentMonth ? currentMonth : startMonth;
  const dueDate = computeDueDate(targetMonth, subscriber.billing_day);
  db.monthly_invoices.push({
    id: generateId(),
    subscriber_id: subscriber.id,
    subscription_id: subRecord.id,
    billing_month: targetMonth,
    due_date: dueDate,
    expected_amount_xof: subscriber.monthly_rate_xof,
    paid_amount_xof: 0,
    balance_xof: subscriber.monthly_rate_xof,
    status: computeInvoiceStatus(subscriber.monthly_rate_xof, 0, dueDate, todayISO),
    source: "system",
    excel_original_status: null,
    is_historical_import: false,
    notes: "",
    created_at: now,
    updated_at: now,
  });

  appendAudit(db, {
    entity_type: "subscriber",
    entity_id: subscriber.id,
    action: "create",
    summary: `Nouvel abonné créé : ${subscriber.full_name} (${subscriber.monthly_rate_xof} FCFA/mois).`,
    before_data: null,
    after_data: subscriber as unknown as Record<string, unknown>,
    actor_id: adminId,
  });

  await writeDatabase(db);
  return subscriber;
}

/**
 * Met à jour un abonné. Si le tarif change, crée un nouvel enregistrement dans subscriptions
 * SANS JAMAIS modifier rétroactivement les mensualités déjà créées.
 */
export async function updateSubscriber(
  subscriberId: string,
  patch: Partial<{
    full_name: string;
    phone: string;
    plan_id: string | null;
    subscription_type: SubscriptionType;
    monthly_rate_xof: number;
    start_date: string;
    billing_day: number;
    address: string;
    wan_ip: string;
    router_equipment: string;
    network_note: string;
    notes: string;
  }>,
  adminId: string | null
): Promise<Subscriber> {
  const db = await readDatabase();
  const sub = db.subscribers.find((s) => s.id === subscriberId);
  if (!sub) throw new Error("Abonné introuvable.");

  const before = { ...sub };
  const now = new Date().toISOString();
  const todayISO = getDakarTodayISO();

  const rateChanged =
    patch.monthly_rate_xof !== undefined &&
    Math.round(patch.monthly_rate_xof) !== sub.monthly_rate_xof;

  if (patch.full_name !== undefined) sub.full_name = patch.full_name.trim();
  if (patch.phone !== undefined) sub.phone = patch.phone.trim();
  if (patch.plan_id !== undefined) sub.plan_id = patch.plan_id;
  if (patch.subscription_type !== undefined)
    sub.subscription_type = patch.subscription_type;
  if (patch.monthly_rate_xof !== undefined)
    sub.monthly_rate_xof = Math.round(patch.monthly_rate_xof);
  if (patch.start_date !== undefined) sub.start_date = patch.start_date;
  if (patch.billing_day !== undefined)
    sub.billing_day = Math.max(1, Math.min(31, Math.round(patch.billing_day)));
  if (patch.address !== undefined) sub.address = patch.address.trim();
  if (patch.wan_ip !== undefined) sub.wan_ip = patch.wan_ip.trim();
  if (patch.router_equipment !== undefined)
    sub.router_equipment = patch.router_equipment.trim();
  if (patch.network_note !== undefined)
    sub.network_note = patch.network_note.trim();
  if (patch.notes !== undefined) sub.notes = patch.notes.trim();
  sub.updated_at = now;

  if (rateChanged) {
    // Clôturer l'ancienne période d'abonnement sans toucher aux anciennes mensualités
    for (const sr of db.subscriptions) {
      if (sr.subscriber_id === sub.id && sr.effective_to === null) {
        sr.effective_to = todayISO;
        sr.status = "ended";
      }
    }
    db.subscriptions.push({
      id: generateId(),
      subscriber_id: sub.id,
      plan_id: sub.plan_id,
      monthly_rate_xof: sub.monthly_rate_xof,
      effective_from: todayISO,
      effective_to: null,
      billing_day: sub.billing_day,
      status: sub.status === "suspended" ? "suspended" : "active",
      change_reason: `Changement de tarif (${before.monthly_rate_xof} -> ${sub.monthly_rate_xof} FCFA). Anciennes mensualités préservées.`,
      created_at: now,
    });
  }

  appendAudit(db, {
    entity_type: "subscriber",
    entity_id: sub.id,
    action: rateChanged ? "update_rate" : "update",
    summary: rateChanged
      ? `Tarif modifié pour ${sub.full_name} : ${before.monthly_rate_xof} -> ${sub.monthly_rate_xof} FCFA (sans effet rétroactif).`
      : `Fiche abonné mise à jour : ${sub.full_name}.`,
    before_data: before as unknown as Record<string, unknown>,
    after_data: sub as unknown as Record<string, unknown>,
    actor_id: adminId,
  });

  await writeDatabase(db);
  return sub;
}

/**
 * Suspend, réactive, résilie ou archive un abonné (statut administratif uniquement).
 */
export async function changeSubscriberStatus(
  subscriberId: string,
  action: "suspend" | "reactivate" | "cancel" | "archive",
  reason: string,
  adminId: string | null
): Promise<{ subscriber: Subscriber; history: SuspensionHistory | null }> {
  const db = await readDatabase();
  const sub = db.subscribers.find((s) => s.id === subscriberId);
  if (!sub) throw new Error("Abonné introuvable.");

  const beforeStatus = sub.status;
  const now = new Date().toISOString();

  const nextStatusMap: Record<typeof action, SubscriberStatus> = {
    suspend: "suspended",
    reactivate: "active",
    cancel: "cancelled",
    archive: "archived",
  };
  sub.status = nextStatusMap[action];
  if (action === "archive") {
    sub.archived_at = now;
  } else if (action === "reactivate") {
    sub.archived_at = null;
  }
  sub.updated_at = now;

  let history: SuspensionHistory | null = null;
  if (action === "suspend" || action === "reactivate" || action === "cancel") {
    history = {
      id: generateId(),
      subscriber_id: sub.id,
      action,
      reason: reason.trim() || (action === "reactivate" ? "Réactivation administrative" : "Motif non précisé"),
      effective_date: now,
      network_action_note:
        action === "suspend" || action === "cancel"
          ? "RAPPEL : L'application ne coupe pas Starlink automatiquement. Effectuer la coupure physique manuellement sur le routeur."
          : "RAPPEL : Vérifier manuellement le rétablissement physique de la connexion sur l'installation Starlink.",
      performed_by: adminId,
      created_at: now,
    };
    db.suspension_history.unshift(history);
  }

  appendAudit(db, {
    entity_type: "subscriber",
    entity_id: sub.id,
    action,
    summary: `Statut administratif de ${sub.full_name} : ${beforeStatus} -> ${sub.status}. Motif : ${reason || "—"}`,
    before_data: { status: beforeStatus },
    after_data: { status: sub.status, reason },
    actor_id: adminId,
  });

  await writeDatabase(db);
  return { subscriber: sub, history };
}

/**
 * Modifie le tarif d'une offre dans les paramètres.
 * Ne modifie JAMAIS rétroactivement les anciennes mensualités.
 */
export async function updateSubscriptionPlanPrice(
  planId: string,
  newPriceXof: number,
  applyToFutureActiveSubscribers: boolean,
  adminId: string | null
): Promise<{ plan: SubscriptionPlan; affectedSubscribers: number }> {
  const db = await readDatabase();
  const plan = db.subscription_plans.find((p) => p.id === planId);
  if (!plan) throw new Error("Offre tarifaire introuvable.");

  const oldPrice = plan.monthly_price_xof;
  const rounded = Math.max(0, Math.round(newPriceXof));
  const now = new Date().toISOString();
  const todayISO = getDakarTodayISO();

  plan.monthly_price_xof = rounded;
  plan.updated_at = now;

  let affectedSubscribers = 0;
  if (applyToFutureActiveSubscribers && oldPrice !== rounded) {
    for (const sub of db.subscribers) {
      if (sub.plan_id === plan.id && sub.status === "active") {
        sub.monthly_rate_xof = rounded;
        sub.updated_at = now;
        for (const sr of db.subscriptions) {
          if (sr.subscriber_id === sub.id && sr.effective_to === null) {
            sr.effective_to = todayISO;
            sr.status = "ended";
          }
        }
        db.subscriptions.push({
          id: generateId(),
          subscriber_id: sub.id,
          plan_id: plan.id,
          monthly_rate_xof: rounded,
          effective_from: todayISO,
          effective_to: null,
          billing_day: sub.billing_day,
          status: "active",
          change_reason: `Mise à jour tarif global « ${plan.name} » (${oldPrice} -> ${rounded} FCFA). Anciennes mensualités intactes.`,
          created_at: now,
        });
        affectedSubscribers += 1;
      }
    }
  }

  appendAudit(db, {
    entity_type: "subscription_plan",
    entity_id: plan.id,
    action: "update_price",
    summary: `Tarif « ${plan.name} » modifié : ${oldPrice} -> ${rounded} FCFA (${affectedSubscribers} abonné(s) actif(s) mis à jour pour les futures mensualités ; historique inchangé).`,
    before_data: { monthly_price_xof: oldPrice },
    after_data: { monthly_price_xof: rounded, affectedSubscribers },
    actor_id: adminId,
  });

  await writeDatabase(db);
  return { plan, affectedSubscribers };
}

/**
 * Génère automatiquement les mensualités manquantes pour un mois donné (YYYY-MM).
 * Unicité stricte garantie par (subscriber_id, billing_month).
 */
export async function generateMonthlyInvoices(
  billingMonth: string,
  adminId: string | null,
  todayISO: string = getDakarTodayISO()
): Promise<{ created: number; skipped: number; updatedOverdue: number }> {
  const db = await readDatabase();
  const now = new Date().toISOString();
  let created = 0;
  let skipped = 0;

  for (const sub of db.subscribers) {
    if (sub.status !== "active") {
      skipped += 1;
      continue;
    }
    const startMonth = sub.start_date.slice(0, 7);
    if (startMonth > billingMonth) {
      skipped += 1;
      continue;
    }

    const exists = db.monthly_invoices.some(
      (inv) => inv.subscriber_id === sub.id && inv.billing_month === billingMonth
    );
    if (exists) {
      skipped += 1;
      continue;
    }

    const activeSub = db.subscriptions.find(
      (s) => s.subscriber_id === sub.id && s.effective_to === null
    );
    const dueDate = computeDueDate(billingMonth, sub.billing_day);
    const status = computeInvoiceStatus(sub.monthly_rate_xof, 0, dueDate, todayISO);

    db.monthly_invoices.push({
      id: generateId(),
      subscriber_id: sub.id,
      subscription_id: activeSub?.id ?? null,
      billing_month: billingMonth,
      due_date: dueDate,
      expected_amount_xof: sub.monthly_rate_xof,
      paid_amount_xof: 0,
      balance_xof: sub.monthly_rate_xof,
      status,
      source: "system",
      excel_original_status: null,
      is_historical_import: false,
      notes: "",
      created_at: now,
      updated_at: now,
    });
    created += 1;
  }

  let updatedOverdue = 0;
  for (const inv of db.monthly_invoices) {
    if (inv.status === "unpaid" && inv.balance_xof > 0 && inv.due_date < todayISO) {
      inv.status = "overdue";
      inv.updated_at = now;
      updatedOverdue += 1;
    }
  }

  if (created > 0) {
    appendAudit(db, {
      entity_type: "monthly_invoices",
      entity_id: billingMonth,
      action: "generate_month",
      summary: `Génération des mensualités pour ${formatMonthShort(billingMonth)} : ${created} créée(s), ${skipped} ignorée(s).`,
      before_data: null,
      after_data: { billingMonth, created, skipped, updatedOverdue },
      actor_id: adminId,
    });
  }

  await writeDatabase(db);
  return { created, skipped, updatedOverdue };
}

function generateReceiptNumber(db: DatabaseState, paymentDateISO: string): string {
  const ym = paymentDateISO.slice(0, 7).replace("-", "");
  const prefix = `MGW-${ym}-`;
  const existingForMonth = db.payments.filter((p) =>
    p.receipt_number.startsWith(prefix)
  );
  const seq = existingForMonth.length + 1;
  return `${prefix}${String(seq).padStart(4, "0")}`;
}

export interface RecordPaymentInput {
  idempotency_key: string;
  subscriber_id: string;
  amount_xof: number;
  payment_method: PaymentMethod;
  reference?: string;
  notes?: string;
  payment_date?: string;
  synced_from_offline?: boolean;
  offline_created_at?: string | null;
  allocations: Array<{
    invoice_id: string;
    amount_xof: number;
  }>;
}

/**
 * Enregistre un paiement (total, partiel ou réparti sur plusieurs mensualités).
 * - Protégé contre les doublons par idempotency_key.
 * - Chaque répartition est explicite, vérifiable et enregistrée dans payment_allocations.
 */
export async function recordPayment(
  input: RecordPaymentInput,
  adminId: string | null,
  todayISO: string = getDakarTodayISO()
): Promise<{
  payment: Payment;
  allocations: PaymentAllocation[];
  updatedInvoices: MonthlyInvoice[];
  duplicate: boolean;
}> {
  const db = await readDatabase();

  // 1. Protection stricte contre les doubles enregistrements accidentels & synchronisation hors ligne
  const existing = db.payments.find(
    (p) => p.idempotency_key === input.idempotency_key
  );
  if (existing) {
    const existingAllocs = db.payment_allocations.filter(
      (a) => a.payment_id === existing.id
    );
    const affectedIds = new Set(existingAllocs.map((a) => a.invoice_id));
    return {
      payment: existing,
      allocations: existingAllocs,
      updatedInvoices: db.monthly_invoices.filter((i) => affectedIds.has(i.id)),
      duplicate: true,
    };
  }

  const subscriber = db.subscribers.find((s) => s.id === input.subscriber_id);
  if (!subscriber) {
    throw new Error("Abonné introuvable.");
  }

  const totalAmount = Math.round(input.amount_xof);
  if (totalAmount <= 0) {
    throw new Error("Le montant du paiement doit être strictement supérieur à 0 FCFA.");
  }

  if (!input.allocations || input.allocations.length === 0) {
    throw new Error("Veuillez sélectionner au moins une mensualité à régler.");
  }

  const allocSum = input.allocations.reduce(
    (sum, a) => sum + Math.round(a.amount_xof),
    0
  );
  if (allocSum !== totalAmount) {
    throw new Error(
      `La somme des montants répartis (${allocSum} FCFA) doit être égale au montant encaissé (${totalAmount} FCFA).`
    );
  }

  const invoiceTargets: Array<{ invoice: MonthlyInvoice; amount: number }> = [];
  const seenInvoices = new Set<string>();
  for (const alloc of input.allocations) {
    const amount = Math.round(alloc.amount_xof);
    if (amount <= 0) {
      throw new Error("Chaque part affectée à une mensualité doit être supérieure à 0 FCFA.");
    }
    if (seenInvoices.has(alloc.invoice_id)) {
      throw new Error("Une même mensualité ne peut pas apparaître deux fois dans la répartition.");
    }
    seenInvoices.add(alloc.invoice_id);

    const inv = db.monthly_invoices.find(
      (i) => i.id === alloc.invoice_id && i.subscriber_id === subscriber.id
    );
    if (!inv) {
      throw new Error("Mensualité introuvable pour cet abonné.");
    }
    if (inv.status === "not_applicable") {
      throw new Error(`La mensualité ${inv.billing_month} est marquée Non applicable.`);
    }
    if (amount > inv.balance_xof) {
      throw new Error(
        `Le montant affecté (${amount} FCFA) dépasse le solde restant (${inv.balance_xof} FCFA) pour ${formatMonthShort(inv.billing_month)}.`
      );
    }
    invoiceTargets.push({ invoice: inv, amount });
  }

  const now = new Date().toISOString();
  const paymentDate = input.payment_date || now;
  const receiptNumber = generateReceiptNumber(db, paymentDate);

  const payment: Payment = {
    id: generateId(),
    receipt_number: receiptNumber,
    idempotency_key: input.idempotency_key,
    subscriber_id: subscriber.id,
    amount_xof: totalAmount,
    payment_method: input.payment_method,
    reference: (input.reference ?? "").trim(),
    payment_date: paymentDate,
    is_historical_import: false,
    synced_from_offline: Boolean(input.synced_from_offline),
    offline_created_at: input.offline_created_at ?? null,
    notes: (input.notes ?? "").trim(),
    recorded_by: adminId,
    created_at: now,
  };

  db.payments.unshift(payment);

  const createdAllocations: PaymentAllocation[] = [];
  const updatedInvoices: MonthlyInvoice[] = [];

  for (const { invoice, amount } of invoiceTargets) {
    const alloc: PaymentAllocation = {
      id: generateId(),
      payment_id: payment.id,
      invoice_id: invoice.id,
      amount_xof: amount,
      created_at: now,
    };
    db.payment_allocations.push(alloc);
    createdAllocations.push(alloc);

    invoice.paid_amount_xof += amount;
    invoice.balance_xof = Math.max(
      invoice.expected_amount_xof - invoice.paid_amount_xof,
      0
    );
    invoice.status = computeInvoiceStatus(
      invoice.expected_amount_xof,
      invoice.paid_amount_xof,
      invoice.due_date,
      todayISO,
      false
    );
    invoice.updated_at = now;
    updatedInvoices.push(invoice);
  }

  const periodsLabel = updatedInvoices
    .map((i) => formatMonthShort(i.billing_month))
    .join(", ");

  appendAudit(db, {
    entity_type: "payment",
    entity_id: payment.id,
    action: "record_payment",
    summary: `Paiement ${receiptNumber} de ${totalAmount} FCFA (${payment.payment_method}) enregistré pour ${subscriber.full_name} — Période(s) : ${periodsLabel}.`,
    before_data: null,
    after_data: {
      receipt_number: receiptNumber,
      amount_xof: totalAmount,
      payment_method: payment.payment_method,
      allocations: createdAllocations,
      synced_from_offline: payment.synced_from_offline,
    },
    actor_id: adminId,
  });

  await writeDatabase(db);
  return {
    payment,
    allocations: createdAllocations,
    updatedInvoices,
    duplicate: false,
  };
}

/**
 * Calcule tous les indicateurs du tableau de bord directement depuis la base de données.
 */
export async function getDashboardData(options?: {
  month?: string; // YYYY-MM ou "all"
  year?: string; // YYYY ou "all"
  todayISO?: string;
}) {
  const db = await readDatabase();
  const todayISO = options?.todayISO || getDakarTodayISO();
  const currentCalendarMonth = todayISO.slice(0, 7);
  // Paiement le mois suivant (M+1) : en décembre 2026, on encaisse la consommation de novembre 2026
  const defaultConsumptionMonth = addMonths(currentCalendarMonth, -1);
  const selectedMonth = options?.month || defaultConsumptionMonth;
  const selectedYear = options?.year || todayISO.slice(0, 4);

  if (refreshOverdueStatuses(db.monthly_invoices, todayISO, db.subscribers)) {
    await writeDatabase(db);
  }

  const subscriberMap = new Map(db.subscribers.map((s) => [s.id, s]));

  // Mensualités filtrées selon le filtre mensuel / annuel
  const activeInvoicesAll = db.monthly_invoices.filter(
    (i) => i.status !== "not_applicable"
  );

  const monthInvoices =
    selectedMonth === "all"
      ? activeInvoicesAll.filter((i) =>
          selectedYear === "all" ? true : i.billing_month.startsWith(selectedYear)
        )
      : activeInvoicesAll.filter((i) => i.billing_month === selectedMonth);

  const expectedMonth = monthInvoices.reduce(
    (s, i) => s + i.expected_amount_xof,
    0
  );
  const collectedMonth = monthInvoices.reduce(
    (s, i) => s + i.paid_amount_xof,
    0
  );
  const remainingMonth = monthInvoices.reduce((s, i) => s + i.balance_xof, 0);
  const recoveryRate =
    expectedMonth > 0 ? Math.round((collectedMonth / expectedMonth) * 100) : 0;

  const totalCollectedAllTime = activeInvoicesAll.reduce(
    (s, i) => s + i.paid_amount_xof,
    0
  );
  const totalRemainingAllTime = activeInvoicesAll.reduce(
    (s, i) => s + i.balance_xof,
    0
  );

  // Abonnements
  const nonArchived = db.subscribers.filter((s) => s.status !== "archived");
  const activeSubscribers = nonArchived.filter((s) => s.status === "active");
  const suspendedSubscribers = nonArchived.filter((s) => s.status === "suspended");
  const cancelledSubscribers = nonArchived.filter((s) => s.status === "cancelled");
  const newSubscribersInPeriod = nonArchived.filter((s) =>
    selectedMonth === "all"
      ? selectedYear === "all"
        ? true
        : s.start_date.startsWith(selectedYear)
      : s.start_date.startsWith(selectedMonth)
  );

  // Suivi quotidien
  const dueToday = activeInvoicesAll
    .filter((i) => i.balance_xof > 0 && i.due_date === todayISO)
    .map((i) => ({
      invoice: i,
      subscriber: subscriberMap.get(i.subscriber_id) ?? null,
    }));

  const overdueInvoices = activeInvoicesAll
    .filter(
      (i) =>
        i.balance_xof > 0 &&
        (i.status === "overdue" || i.due_date < todayISO)
    )
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .map((i) => ({
      invoice: i,
      subscriber: subscriberMap.get(i.subscriber_id) ?? null,
    }));

  const next7DaysEnd = addDaysISO(todayISO, 7);
  const upcomingDue = activeInvoicesAll
    .filter(
      (i) =>
        i.balance_xof > 0 && i.due_date > todayISO && i.due_date <= next7DaysEnd
    )
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .map((i) => ({
      invoice: i,
      subscriber: subscriberMap.get(i.subscriber_id) ?? null,
    }));

  const recentPayments = db.payments.slice(0, 8).map((p) => ({
    payment: p,
    subscriber: subscriberMap.get(p.subscriber_id) ?? null,
  }));

  // Clients à relancer (agrégés par client avec au moins 1 mensualité échue impayée)
  const relanceMap = new Map<
    string,
    {
      subscriber: Subscriber;
      overdue_count: number;
      overdue_amount_xof: number;
      oldest_due_date: string;
    }
  >();
  for (const item of overdueInvoices) {
    if (!item.subscriber) continue;
    const prev = relanceMap.get(item.subscriber.id);
    if (!prev) {
      relanceMap.set(item.subscriber.id, {
        subscriber: item.subscriber,
        overdue_count: 1,
        overdue_amount_xof: item.invoice.balance_xof,
        oldest_due_date: item.invoice.due_date,
      });
    } else {
      prev.overdue_count += 1;
      prev.overdue_amount_xof += item.invoice.balance_xof;
      if (item.invoice.due_date < prev.oldest_due_date) {
        prev.oldest_due_date = item.invoice.due_date;
      }
    }
  }
  const clientsToFollowUp = Array.from(relanceMap.values()).sort(
    (a, b) => b.overdue_amount_xof - a.overdue_amount_xof
  );

  // Graphiques mensuels (filtrés par année si sélectionnée)
  const monthsSet = new Set<string>();
  for (const inv of activeInvoicesAll) {
    if (selectedYear === "all" || inv.billing_month.startsWith(selectedYear)) {
      monthsSet.add(inv.billing_month);
    }
  }
  const sortedMonths = Array.from(monthsSet).sort(compareBillingMonths);

  const expenses = db.expenses ?? [];
  const extraRevenues = db.extra_revenues ?? [];
  const totalEntryFeesAllTime = extraRevenues.reduce(
    (s, r) => s + r.total_amount_xof,
    0
  );
  const totalGlobalRevenueAllTime = totalCollectedAllTime + totalEntryFeesAllTime;
  const totalStarlinkAllTime = expenses
    .filter((e) => e.category === "starlink")
    .reduce((s, e) => s + e.total_amount_xof, 0);
  const totalHardwareAllTime = expenses
    .filter((e) => e.category === "materiel")
    .reduce((s, e) => s + e.total_amount_xof, 0);
  const totalOtherExpensesAllTime = expenses
    .filter((e) => e.category !== "starlink" && e.category !== "materiel")
    .reduce((s, e) => s + e.total_amount_xof, 0);
  const totalExpensesAllTime =
    totalStarlinkAllTime + totalHardwareAllTime + totalOtherExpensesAllTime;

  const periodExpenses = expenses
    .filter((e) => {
      if (!e.billing_month) return false;
      if (selectedMonth === "all") {
        return selectedYear === "all" ? true : e.billing_month.startsWith(selectedYear);
      }
      return e.billing_month === selectedMonth;
    })
    .reduce((s, e) => s + e.total_amount_xof, 0);

  const revenueSeries = sortedMonths.map((m) => {
    const invs = activeInvoicesAll.filter((i) => i.billing_month === m);
    const attendu = invs.reduce((s, i) => s + i.expected_amount_xof, 0);
    const encaisse = invs.reduce((s, i) => s + i.paid_amount_xof, 0);
    const restant = invs.reduce((s, i) => s + i.balance_xof, 0);
    const fraisMois = expenses
      .filter((e) => e.billing_month === m)
      .reduce((s, e) => s + e.total_amount_xof, 0);
    return {
      month: m,
      label: formatMonthShort(m),
      attendu,
      encaisse,
      restant,
      frais: fraisMois,
      benefice: encaisse - fraisMois,
      abonnesActifs: invs.length,
    };
  });

  // Répartition par offre
  const planDistMap = new Map<string, { name: string; count: number; monthlyRevenue: number }>();
  for (const s of nonArchived) {
    const key = `${s.subscription_type} (${s.monthly_rate_xof.toLocaleString("fr-FR")} F)`;
    const prev = planDistMap.get(key) ?? { name: key, count: 0, monthlyRevenue: 0 };
    prev.count += 1;
    if (s.status === "active") prev.monthlyRevenue += s.monthly_rate_xof;
    planDistMap.set(key, prev);
  }
  const planDistribution = Array.from(planDistMap.values());

  const availableMonths = Array.from(
    new Set(activeInvoicesAll.map((i) => i.billing_month))
  ).sort(compareBillingMonths);
  const availableYears = Array.from(
    new Set(availableMonths.map((m) => m.slice(0, 4)))
  ).sort();

  // Suivi détaillé des paiements du mois ciblé (effectués / en échéance / non effectués)
  // Consommation du mois M payable au mois M+1
  const trackingMonth = selectedMonth === "all" ? defaultConsumptionMonth : selectedMonth;
  const trackingPaymentMonth = addMonths(trackingMonth, 1);
  const trackingInvoices = activeInvoicesAll
    .filter((i) => i.billing_month === trackingMonth)
    .map((i) => ({
      invoice: i,
      subscriber: subscriberMap.get(i.subscriber_id) ?? null,
    }))
    .sort((a, b) => a.invoice.due_date.localeCompare(b.invoice.due_date));

  const monthPaid = trackingInvoices.filter((x) => x.invoice.balance_xof === 0);
  const monthDue = trackingInvoices.filter(
    (x) => x.invoice.balance_xof > 0 && x.invoice.due_date >= todayISO
  );
  const monthUnpaid = trackingInvoices.filter(
    (x) => x.invoice.balance_xof > 0 && x.invoice.due_date < todayISO
  );

  return {
    todayISO,
    selectedMonth,
    selectedYear,
    hasImportedData: db.subscribers.length > 0,
    availableMonths,
    availableYears,
    currentMonthPayments: {
      month: trackingMonth,
      paymentMonth: trackingPaymentMonth,
      paid: monthPaid,
      paidTotalXof: monthPaid.reduce((s, x) => s + x.invoice.paid_amount_xof, 0),
      due: monthDue,
      dueTotalXof: monthDue.reduce((s, x) => s + x.invoice.balance_xof, 0),
      unpaid: monthUnpaid,
      unpaidTotalXof: monthUnpaid.reduce((s, x) => s + x.invoice.balance_xof, 0),
    },
    finances: {
      revenueSelectedMonth: collectedMonth,
      expectedSelectedMonth: expectedMonth,
      remainingSelectedMonth: remainingMonth,
      recoveryRateSelectedMonth: recoveryRate,
      totalCollectedAllTime,
      totalEntryFeesAllTime,
      totalGlobalRevenueAllTime,
      totalRemainingAllTime,
      expensesSelectedMonth: periodExpenses,
      profitSelectedMonth: collectedMonth - periodExpenses,
      totalStarlinkAllTime,
      totalHardwareAllTime,
      totalOtherExpensesAllTime,
      totalExpensesAllTime,
      operatingProfitAllTime:
        totalGlobalRevenueAllTime - totalStarlinkAllTime - totalOtherExpensesAllTime,
      netProfitAllTime: totalGlobalRevenueAllTime - totalExpensesAllTime,
    },
    subscriptions: {
      total: nonArchived.length,
      active: activeSubscribers.length,
      suspended: suspendedSubscribers.length,
      cancelled: cancelledSubscribers.length,
      newInPeriod: newSubscribersInPeriod.length,
    },
    daily: {
      dueToday,
      overdueCount: overdueInvoices.length,
      overdueInvoices: overdueInvoices.slice(0, 12),
      upcomingDue,
      recentPayments,
      clientsToFollowUp,
    },
    charts: {
      revenueSeries,
      planDistribution,
    },
  };
}

/**
 * Calcule la vue détaillée des impayés en distinguant :
 * - Les impayés historiques / échus (due_date < todayISO)
 * - Les mensualités actuellement exigibles / à échoir ce mois-ci (due_date >= todayISO)
 */
export async function getUnpaidOverview(todayISO: string = getDakarTodayISO()) {
  const db = await readDatabase();
  if (refreshOverdueStatuses(db.monthly_invoices, todayISO, db.subscribers)) {
    await writeDatabase(db);
  }

  const currentMonth = todayISO.slice(0, 7);

  const items = db.subscribers
    .filter((s) => s.status !== "archived")
    .map((sub) => {
      const subInvoices = db.monthly_invoices
        .filter((i) => i.subscriber_id === sub.id && i.status !== "not_applicable")
        .sort((a, b) => a.billing_month.localeCompare(b.billing_month));

      const unpaidInvoices = subInvoices.filter((i) => i.balance_xof > 0);
      const historicalOverdue = unpaidInvoices.filter((i) => i.due_date < todayISO);
      // En mode paiement M+1, une mensualité est exigible ce mois-ci si son échéance tombe dans le mois courant
      const currentlyDue = unpaidInvoices.filter(
        (i) => i.due_date >= todayISO && i.due_date.slice(0, 7) <= currentMonth
      );
      const futureUnpaid = unpaidInvoices.filter(
        (i) => i.due_date >= todayISO && i.due_date.slice(0, 7) > currentMonth
      );

      const subPayments = db.payments
        .filter((p) => p.subscriber_id === sub.id)
        .sort((a, b) =>
          (b.payment_date || b.created_at).localeCompare(a.payment_date || a.created_at)
        );
      const lastRecordedPayment = subPayments[0] ?? null;
      const lastPaidInvoice = [...subInvoices]
        .reverse()
        .find((i) => i.paid_amount_xof > 0);

      const nextDueInvoice = unpaidInvoices[0] ?? null;

      return {
        subscriber: sub,
        unpaid_count: unpaidInvoices.length,
        total_due_xof: unpaidInvoices.reduce((s, i) => s + i.balance_xof, 0),
        historical_overdue_count: historicalOverdue.length,
        historical_overdue_xof: historicalOverdue.reduce((s, i) => s + i.balance_xof, 0),
        currently_due_count: currentlyDue.length,
        currently_due_xof: currentlyDue.reduce((s, i) => s + i.balance_xof, 0),
        future_unpaid_xof: futureUnpaid.reduce((s, i) => s + i.balance_xof, 0),
        last_payment_date:
          lastRecordedPayment?.payment_date ||
          (lastPaidInvoice ? `Mois ${formatMonthShort(lastPaidInvoice.billing_month)} (Excel)` : null),
        next_due_date: nextDueInvoice?.due_date ?? null,
        unpaid_invoices: unpaidInvoices,
      };
    })
    .filter((row) => row.total_due_xof > 0)
    .sort((a, b) => b.historical_overdue_xof - a.historical_overdue_xof || b.total_due_xof - a.total_due_xof);

  return {
    todayISO,
    total_clients_with_debt: items.length,
    total_historical_overdue_xof: items.reduce((s, r) => s + r.historical_overdue_xof, 0),
    total_currently_due_xof: items.reduce((s, r) => s + r.currently_due_xof, 0),
    total_remaining_all_xof: items.reduce((s, r) => s + r.total_due_xof, 0),
    items,
  };
}

/**
 * Ajoute un nouveau frais (abonnement Starlink, matériel, maintenance ou autre).
 */
export async function createExpense(
  input: {
    label: string;
    category: ExpenseCategory;
    billing_month?: string | null;
    expense_date: string;
    quantity: number;
    unit_price_xof: number;
    notes?: string;
  },
  adminId: string | null
): Promise<Expense> {
  const db = await readDatabase();
  const now = new Date().toISOString();
  const quantity = Math.max(1, Math.round(input.quantity));
  const unitPrice = Math.max(0, Math.round(input.unit_price_xof));
  const total = quantity * unitPrice;

  const expense: Expense = {
    id: generateId(),
    label: input.label.trim(),
    category: input.category,
    billing_month: input.billing_month || null,
    expense_date: input.expense_date,
    quantity,
    unit_price_xof: unitPrice,
    total_amount_xof: total,
    notes: (input.notes ?? "").trim(),
    created_at: now,
  };

  db.expenses = [expense, ...(db.expenses ?? [])];
  db.expenses_seeded = true;

  appendAudit(db, {
    entity_type: "expense",
    entity_id: expense.id,
    action: "create",
    summary: `Nouveau frais ajouté (${expense.category}) : ${expense.label} — ${total} FCFA.`,
    before_data: null,
    after_data: expense as unknown as Record<string, unknown>,
    actor_id: adminId,
  });

  await writeDatabase(db);
  return expense;
}

/**
 * Supprime un frais saisi par erreur (avec journalisation d'audit).
 */
export async function deleteExpense(
  expenseId: string,
  adminId: string | null
): Promise<boolean> {
  const db = await readDatabase();
  const list = db.expenses ?? [];
  const target = list.find((e) => e.id === expenseId);
  if (!target) return false;

  db.expenses = list.filter((e) => e.id !== expenseId);
  appendAudit(db, {
    entity_type: "expense",
    entity_id: expenseId,
    action: "delete",
    summary: `Frais supprimé : ${target.label} (${target.total_amount_xof} FCFA).`,
    before_data: target as unknown as Record<string, unknown>,
    after_data: null,
    actor_id: adminId,
  });

  await writeDatabase(db);
  return true;
}

/**
 * Calcule le CA mensuel, les frais Starlink, les investissements matériel et les bénéfices nets.
 */
export async function getProfitabilityOverview(yearFilter: string = "all") {
  const db = await readDatabase();
  const expenses = db.expenses ?? [];
  const activeInvoices = db.monthly_invoices.filter(
    (i) => i.status !== "not_applicable"
  );

  const monthsSet = new Set<string>();
  for (const inv of activeInvoices) {
    if (yearFilter === "all" || inv.billing_month.startsWith(yearFilter)) {
      monthsSet.add(inv.billing_month);
    }
  }
  for (const exp of expenses) {
    if (
      exp.billing_month &&
      (yearFilter === "all" || exp.billing_month.startsWith(yearFilter))
    ) {
      monthsSet.add(exp.billing_month);
    }
  }

  const sortedMonths = Array.from(monthsSet).sort(compareBillingMonths);

  const monthlySeries = sortedMonths.map((m) => {
    const invs = activeInvoices.filter((i) => i.billing_month === m);
    const caExpectedXof = invs.reduce((s, i) => s + i.expected_amount_xof, 0);
    const caCollectedXof = invs.reduce((s, i) => s + i.paid_amount_xof, 0);

    const monthExpenses = expenses.filter((e) => e.billing_month === m);
    const starlinkXof = monthExpenses
      .filter((e) => e.category === "starlink")
      .reduce((s, e) => s + e.total_amount_xof, 0);
    const otherMonthlyExpensesXof = monthExpenses
      .filter((e) => e.category !== "starlink")
      .reduce((s, e) => s + e.total_amount_xof, 0);
    const totalMonthlyExpensesXof = starlinkXof + otherMonthlyExpensesXof;
    const monthlyProfitXof = caCollectedXof - totalMonthlyExpensesXof;
    const marginRate =
      caCollectedXof > 0
        ? Math.round((monthlyProfitXof / caCollectedXof) * 100)
        : 0;

    return {
      month: m,
      label: formatMonthShort(m),
      caExpectedXof,
      caCollectedXof,
      starlinkXof,
      otherMonthlyExpensesXof,
      totalMonthlyExpensesXof,
      monthlyProfitXof,
      marginRate,
    };
  });

  const totalCaExpectedXof = activeInvoices.reduce(
    (s, i) => s + i.expected_amount_xof,
    0
  );
  const totalCaCollectedXof = activeInvoices.reduce(
    (s, i) => s + i.paid_amount_xof,
    0
  );
  const extraRevenues = db.extra_revenues ?? [];
  const totalEntryFeesXof = extraRevenues.reduce(
    (s, r) => s + r.total_amount_xof,
    0
  );
  const totalGlobalRevenueXof = totalCaCollectedXof + totalEntryFeesXof;
  const totalStarlinkXof = expenses
    .filter((e) => e.category === "starlink")
    .reduce((s, e) => s + e.total_amount_xof, 0);
  const totalHardwareXof = expenses
    .filter((e) => e.category === "materiel")
    .reduce((s, e) => s + e.total_amount_xof, 0);
  const totalOtherExpensesXof = expenses
    .filter((e) => e.category !== "starlink" && e.category !== "materiel")
    .reduce((s, e) => s + e.total_amount_xof, 0);

  const operatingProfitXof =
    totalGlobalRevenueXof - totalStarlinkXof - totalOtherExpensesXof;
  const totalExpensesAllXof =
    totalStarlinkXof + totalHardwareXof + totalOtherExpensesXof;
  const netProfitAfterHardwareXof = totalGlobalRevenueXof - totalExpensesAllXof;
  const hardwareRecoveryRate =
    totalHardwareXof > 0
      ? Math.round((operatingProfitXof / totalHardwareXof) * 100)
      : 100;

  return {
    summary: {
      totalCaExpectedXof,
      totalCaCollectedXof,
      totalEntryFeesXof,
      totalGlobalRevenueXof,
      totalStarlinkXof,
      totalHardwareXof,
      totalOtherExpensesXof,
      totalExpensesAllXof,
      operatingProfitXof,
      netProfitAfterHardwareXof,
      hardwareRecoveryRate,
    },
    monthlySeries,
    expenses: [...expenses].sort((a, b) =>
      b.expense_date.localeCompare(a.expense_date)
    ),
    extraRevenues: [...extraRevenues].sort((a, b) =>
      b.revenue_date.localeCompare(a.revenue_date)
    ),
  };
}

/**
 * Ajoute un frais d'entrée / installation ou autre recette ponctuelle.
 */
export async function createExtraRevenue(
  input: {
    label: string;
    category: "installation" | "autre";
    revenue_date: string;
    quantity: number;
    unit_price_xof: number;
    notes?: string;
  },
  adminId: string | null
): Promise<ExtraRevenue> {
  const db = await readDatabase();
  const now = new Date().toISOString();
  const quantity = Math.max(1, Math.round(input.quantity));
  const unitPrice = Math.max(0, Math.round(input.unit_price_xof));
  const total = quantity * unitPrice;

  const rev: ExtraRevenue = {
    id: generateId(),
    label: input.label.trim(),
    category: input.category,
    revenue_date: input.revenue_date,
    quantity,
    unit_price_xof: unitPrice,
    total_amount_xof: total,
    notes: (input.notes ?? "").trim(),
    created_at: now,
  };

  db.extra_revenues = [rev, ...(db.extra_revenues ?? [])];
  db.extra_revenues_seeded = true;

  appendAudit(db, {
    entity_type: "extra_revenue",
    entity_id: rev.id,
    action: "create",
    summary: `Recette d'entrée / installation ajoutée : ${rev.label} — ${total} FCFA.`,
    before_data: null,
    after_data: rev as unknown as Record<string, unknown>,
    actor_id: adminId,
  });

  await writeDatabase(db);
  return rev;
}

export async function deleteExtraRevenue(
  revenueId: string,
  adminId: string | null
): Promise<boolean> {
  const db = await readDatabase();
  const list = db.extra_revenues ?? [];
  const target = list.find((r) => r.id === revenueId);
  if (!target) return false;

  db.extra_revenues = list.filter((r) => r.id !== revenueId);
  appendAudit(db, {
    entity_type: "extra_revenue",
    entity_id: revenueId,
    action: "delete",
    summary: `Recette supprimée : ${target.label} (${target.total_amount_xof} FCFA).`,
    before_data: target as unknown as Record<string, unknown>,
    after_data: null,
    actor_id: adminId,
  });

  await writeDatabase(db);
  return true;
}
