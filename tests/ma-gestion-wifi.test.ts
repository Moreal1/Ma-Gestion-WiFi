import fs from "fs";
import os from "os";
import path from "path";
import * as XLSX from "xlsx";
import { beforeEach, afterAll, describe, expect, it } from "vitest";
import { computeDueDate } from "@/lib/dates";
import { buildOfficialReconciliationReport } from "@/lib/excel/parser";
import {
  changeSubscriberStatus,
  createExpense,
  createSubscriber,
  deleteExpense,
  generateMonthlyInvoices,
  getDashboardData,
  getProfitabilityOverview,
  getUnpaidOverview,
  recordPayment,
  updateSubscriptionPlanPrice,
  validateAndImportExcel,
} from "@/lib/services/billing";
import { readDatabase } from "@/lib/db/store";
import {
  buildFinancialReportExcel,
  buildFinancialReportPdf,
  buildPaymentReceiptPdf,
} from "@/lib/reports/exports";
import {
  authenticateAdminCredentials,
  createSessionToken,
  verifySessionToken,
} from "@/lib/auth";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mgwifi-test-"));
let dbFile = "";

beforeEach(() => {
  dbFile = path.join(tmpDir, `db-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
  process.env.MGWIFI_DB_PATH = dbFile;
  process.env.MGWIFI_SKIP_AUTO_SEED = "1";
});

afterAll(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("Ma Gestion WiFi — Suite de tests obligatoires", () => {
  it("1. Importation Excel : détecte les 15 abonnés, les écarts Suivi Mensuel vs Résumé et importe sans transactions fictives", async () => {
    const report = buildOfficialReconciliationReport("2026-12-14");

    expect(report.subscribers).toHaveLength(15);
    expect(report.subscribers.filter((s) => s.subscription_type === "Maison")).toHaveLength(11);
    expect(report.subscribers.filter((s) => s.subscription_type === "Routeur partagé")).toHaveLength(4);

    // Vérifie la détection de l'écart exact de 40 000 FCFA (formule manquante sur Maison 11 - Sall_Family)
    expect(report.totals.suivi_expected_xof).toBe(1160000);
    expect(report.totals.resume_expected_xof).toBe(1200000);
    expect(report.totals.difference_expected_xof).toBe(40000);
    expect(report.totals.recomputed_expected_xof).toBe(1200000);
    expect(report.totals.recomputed_paid_xof).toBe(1006500);
    expect(report.totals.recomputed_remaining_xof).toBe(193500);

    // Vérifie que les incohérences sont bien listées
    expect(report.discrepancies.some((d) => d.category === "total_mismatch")).toBe(true);
    expect(
      report.discrepancies.some(
        (d) => d.category === "formula_missing" && d.subscriber_name === "Maison 11 - Sall_Family"
      )
    ).toBe(true);
    expect(
      report.discrepancies.filter((d) => d.category === "start_date_mismatch").length
    ).toBe(4);

    const res = await validateAndImportExcel(report, "admin-singleton-1", "2026-12-14");
    expect(res.importedSubscribers).toBe(15);
    expect(res.importedInvoices).toBe(15 * 16);

    const db = await readDatabase();
    expect(db.subscribers).toHaveLength(15);
    // Vérifie qu'aucune fausse transaction détaillée n'a été inventée
    expect(db.payments).toHaveLength(0);
    // Vérifie que la copie brute historique est conservée
    expect(db.excel_import_batches).toHaveLength(1);
    expect(db.excel_import_batches[0].status).toBe("validated");
    // Vérifie les IP WAN et routeurs partagés conservés
    const gueye = db.subscribers.find((s) => s.full_name === "Maison 1 - Gueye_Family");
    expect(gueye?.wan_ip).toBe("192.168.1.6");
    const fary = db.subscribers.find((s) => s.full_name === "Fary");
    expect(fary?.monthly_rate_xof).toBe(2500);
    expect(fary?.wan_ip).toBe("Diop Family");
  });

  it("2. Calcul des mensualités : unicité et gestion des mois courts en paiement M+1 (février, avril, bissextile, déc->janv)", async () => {
    expect(computeDueDate("2026-01", 30)).toBe("2026-02-28");
    expect(computeDueDate("2026-01", 31)).toBe("2026-02-28");
    expect(computeDueDate("2028-01", 30)).toBe("2028-02-29");
    expect(computeDueDate("2026-03", 31)).toBe("2026-04-30");
    expect(computeDueDate("2026-12", 9)).toBe("2027-01-09");

    const report = buildOfficialReconciliationReport("2026-12-14");
    await validateAndImportExcel(report, "admin-singleton-1", "2026-12-14");

    // Génère Janvier 2027 (14 abonnés actifs, Maison 2 est Suspendu)
    const gen1 = await generateMonthlyInvoices("2027-01", "admin-singleton-1", "2027-01-05");
    expect(gen1.created).toBe(14);
    expect(gen1.skipped).toBe(1);

    // Relancer la génération ne doit créer aucun doublon
    const gen2 = await generateMonthlyInvoices("2027-01", "admin-singleton-1", "2027-01-05");
    expect(gen2.created).toBe(0);
  });

  it("3. Changements de tarifs : n'altère jamais rétroactivement les anciennes mensualités", async () => {
    const report = buildOfficialReconciliationReport("2026-12-14");
    await validateAndImportExcel(report, "admin-singleton-1", "2026-12-14");

    const dbBefore = await readDatabase();
    const maisonPlan = dbBefore.subscription_plans.find((p) => p.code === "MAISON_10000")!;
    const oldDec26Invoices = dbBefore.monthly_invoices.filter(
      (i) => i.billing_month === "2026-12" && i.expected_amount_xof === 10000
    );
    expect(oldDec26Invoices.length).toBeGreaterThan(0);

    // Changement de tarif Maison : 10 000 -> 12 000 FCFA
    const updateRes = await updateSubscriptionPlanPrice(
      maisonPlan.id,
      12000,
      true,
      "admin-singleton-1"
    );
    expect(updateRes.plan.monthly_price_xof).toBe(12000);
    expect(updateRes.affectedSubscribers).toBe(10); // 10 maisons actives (Maison 2 suspendue)

    // Vérifie que toutes les anciennes mensualités de Déc-26 sont toujours à 10 000 FCFA
    const dbAfter = await readDatabase();
    for (const oldInv of oldDec26Invoices) {
      const reloaded = dbAfter.monthly_invoices.find((i) => i.id === oldInv.id)!;
      expect(reloaded.expected_amount_xof).toBe(10000);
    }

    // Les nouvelles mensualités (Janv-27) prennent bien 12 000 FCFA
    await generateMonthlyInvoices("2027-01", "admin-singleton-1", "2027-01-02");
    const dbJan = await readDatabase();
    const gueye = dbJan.subscribers.find((s) => s.full_name === "Maison 1 - Gueye_Family")!;
    const gueyeJan27 = dbJan.monthly_invoices.find(
      (i) => i.subscriber_id === gueye.id && i.billing_month === "2027-01"
    )!;
    expect(gueyeJan27.expected_amount_xof).toBe(12000);
  });

  it("4, 5, 6 & 7. Paiements complets, partiels, répartis multi-mois et prévention des doublons", async () => {
    const report = buildOfficialReconciliationReport("2026-12-14");
    await validateAndImportExcel(report, "admin-singleton-1", "2026-12-14");

    const db = await readDatabase();
    const fall = db.subscribers.find((s) => s.full_name === "Maison 4 - Fall_Family")!;
    const fallNov = db.monthly_invoices.find(
      (i) => i.subscriber_id === fall.id && i.billing_month === "2026-11"
    )!;
    const fallDec = db.monthly_invoices.find(
      (i) => i.subscriber_id === fall.id && i.billing_month === "2026-12"
    )!;

    // Paiement partiel de 4 000 FCFA sur Nov-26
    const p1 = await recordPayment(
      {
        idempotency_key: "key-partial-1",
        subscriber_id: fall.id,
        amount_xof: 4000,
        payment_method: "wave",
        reference: "WV-001",
        allocations: [{ invoice_id: fallNov.id, amount_xof: 4000 }],
      },
      "admin-singleton-1",
      "2026-12-14"
    );
    expect(p1.duplicate).toBe(false);
    expect(p1.updatedInvoices[0].status).toBe("partial");
    expect(p1.updatedInvoices[0].balance_xof).toBe(6000);

    // Tentative de doublon avec la même idempotency_key (ex: double clic ou re-sync hors-ligne)
    const p1Dup = await recordPayment(
      {
        idempotency_key: "key-partial-1",
        subscriber_id: fall.id,
        amount_xof: 4000,
        payment_method: "wave",
        allocations: [{ invoice_id: fallNov.id, amount_xof: 4000 }],
      },
      "admin-singleton-1",
      "2026-12-14"
    );
    expect(p1Dup.duplicate).toBe(true);
    expect(p1Dup.payment.id).toBe(p1.payment.id);

    // Paiement multi-mois de 16 000 FCFA : 6 000 FCFA (solde Nov-26) + 10 000 FCFA (total Déc-26)
    const p2 = await recordPayment(
      {
        idempotency_key: "key-multi-2",
        subscriber_id: fall.id,
        amount_xof: 16000,
        payment_method: "orange_money",
        reference: "OM-002",
        synced_from_offline: true,
        allocations: [
          { invoice_id: fallNov.id, amount_xof: 6000 },
          { invoice_id: fallDec.id, amount_xof: 10000 },
        ],
      },
      "admin-singleton-1",
      "2026-12-14"
    );
    expect(p2.allocations).toHaveLength(2);
    expect(p2.updatedInvoices.every((i) => i.status === "paid" && i.balance_xof === 0)).toBe(true);

    // Rejet si la répartition ne correspond pas au montant total
    await expect(
      recordPayment(
        {
          idempotency_key: "key-invalid-3",
          subscriber_id: fall.id,
          amount_xof: 5000,
          payment_method: "cash",
          allocations: [{ invoice_id: fallDec.id, amount_xof: 3000 }],
        },
        "admin-singleton-1"
      )
    ).rejects.toThrow();
  });

  it("8. Calcul des impayés : sépare impayés historiques échus et mensualités exigibles en cours", async () => {
    const report = buildOfficialReconciliationReport("2026-12-14");
    await validateAndImportExcel(report, "admin-singleton-1", "2026-12-14");

    const unpaid = await getUnpaidOverview("2026-12-14");
    expect(unpaid.total_remaining_all_xof).toBe(193500);
    // Règle M+1 au 14/12/2026 :
    // - Maison 3 (jour 28) : Nov-26 payé, Déc-26 payable le 28/01/2027 (futur, pas échu ni exigible en déc)
    const diop = unpaid.items.find((i) => i.subscriber.full_name === "Maison 3 - Diop_Family")!;
    expect(diop.historical_overdue_xof).toBe(0);
    expect(diop.currently_due_xof).toBe(0);
    expect(diop.future_unpaid_xof).toBe(10000);

    // - Maison 5 (jour 16) : Nov-26 payable le 16/12/2026 (exigible en cours), Déc-26 payable le 16/01/2027
    const ciss2 = unpaid.items.find((i) => i.subscriber.full_name === "Maison 5 - Ciss_Family2")!;
    expect(ciss2.historical_overdue_xof).toBe(0);
    expect(ciss2.currently_due_xof).toBe(10000);
    expect(ciss2.future_unpaid_xof).toBe(10000);

    // - Maison 4 (jour 7) : Nov-26 était payable le 07/12/2026 (échu / en retard)
    const fall = unpaid.items.find((i) => i.subscriber.full_name === "Maison 4 - Fall_Family")!;
    expect(fall.historical_overdue_xof).toBe(10000);

    // - Maison 2 (Beug_Fallou) : 3 mois passés impayés (Mars, Mai, Juin 2026) -> 30 000 FCFA échus
    const beug = unpaid.items.find((i) => i.subscriber.full_name === "Maison 2 - Beug_Fallou")!;
    expect(beug.historical_overdue_xof).toBe(30000);
    expect(beug.currently_due_xof).toBe(0);
  });

  it("9. Suspensions et réactivations manuelles : historique tracé + rappel Starlink", async () => {
    const sub = await createSubscriber(
      {
        full_name: "Test Client Starlink",
        subscription_type: "Maison",
        monthly_rate_xof: 10000,
        start_date: "2026-12-01",
        billing_day: 5,
      },
      "admin-singleton-1"
    );

    const s1 = await changeSubscriberStatus(
      sub.id,
      "suspend",
      "Impayé de 2 mois",
      "admin-singleton-1"
    );
    expect(s1.subscriber.status).toBe("suspended");
    expect(s1.history?.network_action_note).toContain("Starlink");

    const s2 = await changeSubscriberStatus(
      sub.id,
      "reactivate",
      "Régularisation reçue",
      "admin-singleton-1"
    );
    expect(s2.subscriber.status).toBe("active");
  });

  it("10, 11 & 12. Dashboard, Reçus PDF et Exports Excel/PDF", async () => {
    const report = buildOfficialReconciliationReport("2026-12-14");
    await validateAndImportExcel(report, "admin-singleton-1", "2026-12-14");

    // Au 14/12/2026, les paiements du mois en cours (Décembre 2026) concernent la consommation de Novembre 2026
    const dash = await getDashboardData({ year: "2026", todayISO: "2026-12-14" });
    expect(dash.selectedMonth).toBe("2026-11");
    expect(dash.subscriptions.total).toBe(15);
    expect(dash.subscriptions.active).toBe(14);
    expect(dash.subscriptions.suspended).toBe(1);
    expect(dash.finances.expectedSelectedMonth).toBe(102500);
    expect(dash.finances.revenueSelectedMonth).toBe(52500);
    expect(dash.currentMonthPayments.month).toBe("2026-11");
    expect(dash.currentMonthPayments.paymentMonth).toBe("2026-12");
    expect(dash.currentMonthPayments.paid.length).toBe(6);
    expect(dash.currentMonthPayments.paidTotalXof).toBe(52500);
    // En échéance en décembre (>= 14/12) : Maison 5 (16/12), Maison 6 (20/12), Maison 9 (30/12)
    expect(dash.currentMonthPayments.due.length).toBe(3);
    expect(dash.currentMonthPayments.dueTotalXof).toBe(30000);
    // Non effectués en décembre (< 14/12) : Maison 11 (01/12), Maison 4 (07/12)
    expect(dash.currentMonthPayments.unpaid.length).toBe(2);
    expect(dash.currentMonthPayments.unpaidTotalXof).toBe(20000);

    // Consommation Déc-26 -> payable en Janvier 2027 : aucun retard au 14/12/2026
    const dashDec = await getDashboardData({ month: "2026-12", year: "2026", todayISO: "2026-12-14" });
    expect(dashDec.currentMonthPayments.paymentMonth).toBe("2027-01");
    expect(dashDec.currentMonthPayments.paid.length).toBe(0);
    expect(dashDec.currentMonthPayments.due.length).toBe(11);
    expect(dashDec.currentMonthPayments.unpaid.length).toBe(0);
    expect(dashDec.currentMonthPayments.dueTotalXof).toBe(102500);

    const db = await readDatabase();
    const gueye = db.subscribers.find((s) => s.full_name === "Maison 1 - Gueye_Family")!;
    const gueyeDec = db.monthly_invoices.find(
      (i) => i.subscriber_id === gueye.id && i.billing_month === "2026-12"
    )!;
    const payRes = await recordPayment(
      {
        idempotency_key: "pdf-test-1",
        subscriber_id: gueye.id,
        amount_xof: 10000,
        payment_method: "wave",
        reference: "WV-999",
        allocations: [{ invoice_id: gueyeDec.id, amount_xof: 10000 }],
      },
      "admin-singleton-1",
      "2026-12-14"
    );

    // Reçu PDF
    const receiptPdf = buildPaymentReceiptPdf({
      payment: payRes.payment,
      subscriber: gueye,
      allocations: [{ allocation: payRes.allocations[0], invoice: payRes.updatedInvoices[0] }],
      totalSubscriberRemainingXof: 0,
    });
    expect(receiptPdf.subarray(0, 5).toString("utf-8")).toBe("%PDF-");

    // Rapport PDF
    const reportPdf = buildFinancialReportPdf({
      title: "Rapport Financier",
      periodLabel: "Année 2026",
      rows: [
        {
          billingMonth: "2026-11",
          label: "Novembre 2026",
          subscribersCount: 11,
          expectedXof: 102500,
          collectedXof: 52500,
          remainingXof: 50000,
          recoveryRate: 51,
        },
      ],
      totals: { expectedXof: 102500, collectedXof: 52500, remainingXof: 50000, recoveryRate: 51 },
    });
    expect(reportPdf.subarray(0, 5).toString("utf-8")).toBe("%PDF-");

    // Export Excel (.xlsx)
    const excelBuf = buildFinancialReportExcel({
      rows: [
        {
          billingMonth: "2026-11",
          label: "Novembre 2026",
          subscribersCount: 11,
          expectedXof: 102500,
          collectedXof: 52500,
          remainingXof: 50000,
          recoveryRate: 51,
        },
      ],
      subscribers: db.subscribers,
      payments: [{ payment: payRes.payment, subscriberName: gueye.full_name }],
    });
    const parsedWb = XLSX.read(excelBuf, { type: "buffer" });
    expect(parsedWb.SheetNames).toEqual(["Résumé Financier", "Abonnés", "Paiements"]);
  });

  it("13. Sécurité : authentification administrateur unique et intégrité des jetons HMAC", async () => {
    const valid = await authenticateAdminCredentials(
      "admin@magestionwifi.sn",
      "ChangeMe2026!"
    );
    expect(valid).not.toBeNull();

    const invalid = await authenticateAdminCredentials(
      "admin@magestionwifi.sn",
      "WrongPassword"
    );
    expect(invalid).toBeNull();

    const token = createSessionToken(valid!);
    expect(verifySessionToken(token)?.email).toBe("admin@magestionwifi.sn");
    expect(verifySessionToken(`${token}tampered`)).toBeNull();
  });

  it("14. Base intégrée autonome : pré-remplit automatiquement les 15 abonnés sans import Excel manuel", async () => {
    delete process.env.MGWIFI_SKIP_AUTO_SEED;
    const db = await readDatabase();
    expect(db.subscribers).toHaveLength(15);
    expect(db.monthly_invoices).toHaveLength(15 * 16);
    expect(db.excel_import_batches).toHaveLength(1);
  });

  it("15. Frais Starlink, matériel (588 000 FCFA), CA mensuel, bénéfices et ajout de frais personnalisés", async () => {
    delete process.env.MGWIFI_SKIP_AUTO_SEED;
    const prof = await getProfitabilityOverview("all");

    expect(prof.summary.totalCaCollectedXof).toBe(1006500);
    expect(prof.summary.totalEntryFeesXof).toBe(225000); // 6*20k + 3*25k + 1*30k
    expect(prof.summary.totalGlobalRevenueXof).toBe(1231500);
    expect(prof.summary.totalStarlinkXof).toBe(390000); // 60 000 Janv + 11 * 30 000 Fév-Déc
    expect(prof.summary.totalHardwareXof).toBe(588000); // Kit 305k + 12 routeurs 120k + câbles 66k + ...
    expect(prof.summary.operatingProfitXof).toBe(841500);
    expect(prof.summary.netProfitAfterHardwareXof).toBe(253500);

    const jan26 = prof.monthlySeries.find((m) => m.month === "2026-01")!;
    expect(jan26.caCollectedXof).toBe(52000);
    expect(jan26.starlinkXof).toBe(60000);
    expect(jan26.monthlyProfitXof).toBe(-8000);

    const oct26 = prof.monthlySeries.find((m) => m.month === "2026-10")!;
    expect(oct26.caCollectedXof).toBe(102500);
    expect(oct26.starlinkXof).toBe(30000);
    expect(oct26.monthlyProfitXof).toBe(72500);

    // Ajout d'un frais personnalisé
    const created = await createExpense(
      {
        label: "Maintenance câble terrasse",
        category: "maintenance",
        billing_month: "2026-11",
        expense_date: "2026-11-12",
        quantity: 2,
        unit_price_xof: 2500,
        notes: "Intervention rapide",
      },
      "admin-singleton-1"
    );
    expect(created.total_amount_xof).toBe(5000);

    const profAfter = await getProfitabilityOverview("all");
    expect(profAfter.summary.netProfitAfterHardwareXof).toBe(248500);

    // Suppression du frais
    const deleted = await deleteExpense(created.id, "admin-singleton-1");
    expect(deleted).toBe(true);
  });
});
