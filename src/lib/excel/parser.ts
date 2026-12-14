import * as XLSX from "xlsx";
import {
  ExcelDiscrepancy,
  ExcelMonthlyCell,
  ExcelReconciliationReport,
  ExcelSubscriberRow,
  ExcelSummaryRow,
  InvoiceStatus,
  SubscriberStatus,
  SubscriptionType,
} from "@/types/domain";
import {
  OFFICIAL_ABONNES,
  OFFICIAL_EXCEL_FILENAME,
  OFFICIAL_MONTH_KEYS,
  OFFICIAL_RESUME,
  OFFICIAL_SUIVI_MENSUEL,
} from "./official-snapshot";
import {
  computeDueDate,
  formatMonthShort,
  getDakarTodayISO,
  parseFrenchDateToISO,
  parseFrenchExcelMonth,
} from "@/lib/dates";

function normalizeExcelStatus(
  rawStatus: string,
  billingMonth: string,
  billingDay: number,
  todayISO: string
): InvoiceStatus {
  const cleaned = rawStatus.trim().toLowerCase();
  if (cleaned === "n/a") return "not_applicable";
  if (cleaned === "payé" || cleaned === "paye") return "paid";
  if (cleaned === "en retard") return "overdue";
  if (cleaned === "non payé" || cleaned === "non paye") {
    const due = computeDueDate(billingMonth, billingDay);
    return due < todayISO ? "overdue" : "unpaid";
  }
  // Cellule vide : dans Excel, elle est comptée comme <> "N/A".
  // On distingue si l'échéance est déjà passée ou encore à venir.
  const due = computeDueDate(billingMonth, billingDay);
  return due < todayISO ? "overdue" : "unpaid";
}

function splitWanAndRouter(rawIpOrRouter: string, type: SubscriptionType): { wan_ip: string; router_equipment: string } {
  const val = rawIpOrRouter.trim();
  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(val);
  if (isIp) {
    return { wan_ip: val, router_equipment: type === "Maison" ? "Routeur Maison (Starlink LAN)" : val };
  }
  return { wan_ip: val, router_equipment: val || "Routeur partagé" };
}

function parseCurrency(val: unknown): number {
  if (typeof val === "number") return Math.round(val);
  if (typeof val !== "string") return 0;
  const digits = val.replace(/[^\d.-]/g, "");
  return Math.round(Number(digits) || 0);
}

/**
 * Construit le rapport de rapprochement complet à partir du classeur officiel embarqué.
 */
export function buildOfficialReconciliationReport(todayISO: string = getDakarTodayISO()): ExcelReconciliationReport {
  const subscribers: ExcelSubscriberRow[] = OFFICIAL_ABONNES.map((ab) => {
    const suivi = OFFICIAL_SUIVI_MENSUEL.find((s) => s.numero === ab.numero);
    const { wan_ip, router_equipment } = splitWanAndRouter(ab.adresseIpWan, ab.type);
    return {
      subscriber_number: ab.numero,
      full_name: ab.nom,
      subscription_type: ab.type,
      start_date_abonnes: parseFrenchDateToISO(ab.dateDebut) ?? ab.dateDebut,
      start_date_suivi: suivi ? parseFrenchDateToISO(suivi.dateDebut) ?? suivi.dateDebut : null,
      billing_day: ab.jourPaiement,
      monthly_rate_xof: ab.montantMensuel,
      status: ab.statut === "Suspendu" ? "suspended" : "active",
      wan_ip,
      router_equipment,
    };
  });

  const monthly_cells: ExcelMonthlyCell[] = [];
  for (const suivi of OFFICIAL_SUIVI_MENSUEL) {
    const sub = subscribers.find((s) => s.subscriber_number === suivi.numero);
    const billingDay = sub?.billing_day ?? 1;
    for (const monthKey of OFFICIAL_MONTH_KEYS) {
      const rawStatus = suivi.statutsParMois[monthKey] ?? "";
      const normalized = normalizeExcelStatus(rawStatus, monthKey, billingDay, todayISO);
      const isNA = normalized === "not_applicable";
      const isPaid = normalized === "paid";
      monthly_cells.push({
        subscriber_number: suivi.numero,
        subscriber_name: suivi.nom,
        billing_month: monthKey,
        raw_status: rawStatus,
        normalized_status: normalized,
        expected_amount_xof: isNA ? 0 : suivi.montantMensuel,
        paid_amount_xof: isPaid ? suivi.montantMensuel : 0,
      });
    }
  }

  const summary_rows: ExcelSummaryRow[] = OFFICIAL_RESUME.map((r) => ({
    month_label: r.mois,
    billing_month: r.billingMonth,
    expected_xof: r.montantAttendu,
    collected_xof: r.montantEncaisse,
    remaining_xof: r.resteAPercevoir,
    recovery_rate: r.tauxRecouvrement,
  }));

  const suivi_expected_xof = OFFICIAL_SUIVI_MENSUEL.reduce((s, r) => s + r.totalDuFeuille, 0);
  const suivi_paid_xof = OFFICIAL_SUIVI_MENSUEL.reduce((s, r) => s + r.totalPayeFeuille, 0);
  const suivi_remaining_xof = OFFICIAL_SUIVI_MENSUEL.reduce((s, r) => s + r.resteAPayerFeuille, 0);

  const resume_expected_xof = summary_rows.reduce((s, r) => s + r.expected_xof, 0);
  const resume_paid_xof = summary_rows.reduce((s, r) => s + r.collected_xof, 0);
  const resume_remaining_xof = summary_rows.reduce((s, r) => s + r.remaining_xof, 0);

  const recomputed_expected_xof = monthly_cells.reduce((s, c) => s + c.expected_amount_xof, 0);
  const recomputed_paid_xof = monthly_cells.reduce((s, c) => s + c.paid_amount_xof, 0);
  const recomputed_remaining_xof = recomputed_expected_xof - recomputed_paid_xof;

  const discrepancies = detectDiscrepancies({
    subscribers,
    monthly_cells,
    suivi_expected_xof,
    suivi_remaining_xof,
    resume_expected_xof,
    resume_remaining_xof,
    recomputed_expected_xof,
    recomputed_remaining_xof,
    suiviRowsMeta: OFFICIAL_SUIVI_MENSUEL.map((r) => ({
      numero: r.numero,
      nom: r.nom,
      totalDuFeuille: r.totalDuFeuille,
      resteAPayerFeuille: r.resteAPayerFeuille,
      montantMensuel: r.montantMensuel,
    })),
  });

  return {
    file_name: OFFICIAL_EXCEL_FILENAME,
    analyzed_at: new Date().toISOString(),
    subscribers,
    monthly_cells,
    summary_rows,
    totals: {
      suivi_expected_xof,
      suivi_paid_xof,
      suivi_remaining_xof,
      resume_expected_xof,
      resume_paid_xof,
      resume_remaining_xof,
      recomputed_expected_xof,
      recomputed_paid_xof,
      recomputed_remaining_xof,
      difference_expected_xof: resume_expected_xof - suivi_expected_xof,
      difference_remaining_xof: resume_remaining_xof - suivi_remaining_xof,
    },
    discrepancies,
    raw_snapshot: {
      abonnes_count: subscribers.length,
      suivi_rows_count: OFFICIAL_SUIVI_MENSUEL.length,
      resume_rows_count: summary_rows.length,
      months_covered: [...OFFICIAL_MONTH_KEYS],
    },
  };
}

/**
 * Parse un fichier .xlsx réel uploadé par l'administrateur et génère le rapport de rapprochement.
 */
export function parseUploadedExcelBuffer(
  buffer: ArrayBuffer | Buffer,
  fileName: string,
  todayISO: string = getDakarTodayISO()
): ExcelReconciliationReport {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: false });
  const abonnesSheet = workbook.Sheets["Abonnés"];
  const suiviSheet = workbook.Sheets["Suivi Mensuel"];
  const resumeSheet = workbook.Sheets["Résumé"];

  if (!abonnesSheet || !suiviSheet || !resumeSheet) {
    throw new Error(
      "Le fichier Excel doit contenir les trois feuilles obligatoires : « Abonnés », « Suivi Mensuel » et « Résumé »."
    );
  }

  const abonnesMatrix = XLSX.utils.sheet_to_json<unknown[]>(abonnesSheet, { header: 1, defval: "" });
  const suiviMatrix = XLSX.utils.sheet_to_json<unknown[]>(suiviSheet, { header: 1, defval: "" });
  const resumeMatrix = XLSX.utils.sheet_to_json<unknown[]>(resumeSheet, { header: 1, defval: "" });

  // 1. Parse Abonnés
  const abHeaderIdx = abonnesMatrix.findIndex((row) =>
    row.some((c) => String(c).toLowerCase().includes("nom de l'abonné") || String(c).toLowerCase().includes("nom de l'abonne"))
  );
  if (abHeaderIdx < 0) throw new Error("En-tête introuvable dans la feuille « Abonnés ».");

  const abHeader = abonnesMatrix[abHeaderIdx].map((c) => String(c).trim().toLowerCase());
  const colNum = abHeader.findIndex((h) => h.startsWith("n°") || h === "n");
  const colNom = abHeader.findIndex((h) => h.includes("nom"));
  const colType = abHeader.findIndex((h) => h.includes("type"));
  const colDate = abHeader.findIndex((h) => h.includes("date"));
  const colJour = abHeader.findIndex((h) => h.includes("jour"));
  const colMontant = abHeader.findIndex((h) => h.includes("montant"));
  const colStatut = abHeader.findIndex((h) => h.includes("statut"));
  const colIp = abHeader.findIndex((h) => h.includes("ip") || h.includes("wan"));

  const subscribers: ExcelSubscriberRow[] = [];
  for (let i = abHeaderIdx + 1; i < abonnesMatrix.length; i++) {
    const row = abonnesMatrix[i];
    const nom = String(row[colNom] ?? "").trim();
    if (!nom) continue;
    const numero = Number(row[colNum]) || subscribers.length + 1;
    const rawType = String(row[colType] ?? "Maison").trim();
    const type: SubscriptionType = rawType.toLowerCase().includes("routeur") ? "Routeur partagé" : "Maison";
    const rawStatut = String(row[colStatut] ?? "Actif").trim().toLowerCase();
    const status: SubscriberStatus = rawStatut.includes("suspend")
      ? "suspended"
      : rawStatut.includes("résil") || rawStatut.includes("resil")
        ? "cancelled"
        : "active";
    const rawIp = String(row[colIp] ?? "").trim();
    const { wan_ip, router_equipment } = splitWanAndRouter(rawIp, type);
    const rawDate = String(row[colDate] ?? "").trim();

    subscribers.push({
      subscriber_number: numero,
      full_name: nom,
      subscription_type: type,
      start_date_abonnes: parseFrenchDateToISO(rawDate) ?? rawDate,
      start_date_suivi: null,
      billing_day: Number(row[colJour]) || 1,
      monthly_rate_xof: parseCurrency(row[colMontant]),
      status,
      wan_ip,
      router_equipment,
    });
  }

  // 2. Parse Suivi Mensuel
  const svHeaderIdx = suiviMatrix.findIndex((row) =>
    row.some((c) => String(c).toLowerCase().includes("nom de l'abonné") || String(c).toLowerCase().includes("nom de l'abonne"))
  );
  if (svHeaderIdx < 0) throw new Error("En-tête introuvable dans la feuille « Suivi Mensuel ».");
  const svHeader = suiviMatrix[svHeaderIdx].map((c) => String(c).trim());

  const monthCols: Array<{ colIdx: number; billingMonth: string }> = [];
  svHeader.forEach((h, idx) => {
    const parsed = parseFrenchExcelMonth(h);
    if (parsed) monthCols.push({ colIdx: idx, billingMonth: parsed });
  });

  const svColNom = svHeader.findIndex((h) => h.toLowerCase().includes("nom"));
  const svColDate = svHeader.findIndex((h) => h.toLowerCase().includes("date"));
  const svColMontant = svHeader.findIndex((h) => h.toLowerCase().includes("montant"));
  const svColTotalDu = svHeader.findIndex((h) => h.toLowerCase().includes("total dû") || h.toLowerCase().includes("total du"));
  const svColTotalPaye = svHeader.findIndex((h) => h.toLowerCase().includes("total payé") || h.toLowerCase().includes("total paye"));
  const svColReste = svHeader.findIndex((h) => h.toLowerCase().includes("reste"));

  const monthly_cells: ExcelMonthlyCell[] = [];
  const suiviRowsMeta: Array<{
    numero: number;
    nom: string;
    totalDuFeuille: number;
    resteAPayerFeuille: number;
    montantMensuel: number;
  }> = [];

  let suivi_expected_xof = 0;
  let suivi_paid_xof = 0;
  let suivi_remaining_xof = 0;

  for (let i = svHeaderIdx + 1; i < suiviMatrix.length; i++) {
    const row = suiviMatrix[i];
    const nom = String(row[svColNom] ?? "").trim();
    if (!nom || nom.toUpperCase().includes("TOTAL")) continue;
    const sub = subscribers.find((s) => s.full_name.toLowerCase() === nom.toLowerCase());
    const numero = sub?.subscriber_number ?? i;
    const montant = parseCurrency(row[svColMontant]) || sub?.monthly_rate_xof || 0;
    const startSuivi = parseFrenchDateToISO(String(row[svColDate] ?? ""));
    if (sub && startSuivi) {
      sub.start_date_suivi = startSuivi;
    }

    const totalDu = parseCurrency(row[svColTotalDu]);
    const totalPaye = parseCurrency(row[svColTotalPaye]);
    const reste = parseCurrency(row[svColReste]);
    suivi_expected_xof += totalDu;
    suivi_paid_xof += totalPaye;
    suivi_remaining_xof += reste;

    suiviRowsMeta.push({
      numero,
      nom,
      totalDuFeuille: totalDu,
      resteAPayerFeuille: reste,
      montantMensuel: montant,
    });

    for (const mc of monthCols) {
      const rawStatus = String(row[mc.colIdx] ?? "").trim();
      const normalized = normalizeExcelStatus(rawStatus, mc.billingMonth, sub?.billing_day ?? 1, todayISO);
      const isNA = normalized === "not_applicable";
      const isPaid = normalized === "paid";
      monthly_cells.push({
        subscriber_number: numero,
        subscriber_name: nom,
        billing_month: mc.billingMonth,
        raw_status: rawStatus,
        normalized_status: normalized,
        expected_amount_xof: isNA ? 0 : montant,
        paid_amount_xof: isPaid ? montant : 0,
      });
    }
  }

  // 3. Parse Résumé
  const rsHeaderIdx = resumeMatrix.findIndex((row) =>
    row.some((c) => String(c).toLowerCase().includes("montant attendu"))
  );
  const summary_rows: ExcelSummaryRow[] = [];
  if (rsHeaderIdx >= 0) {
    const rsHeader = resumeMatrix[rsHeaderIdx].map((c) => String(c).trim().toLowerCase());
    const cMois = rsHeader.findIndex((h) => h === "mois");
    const cAttendu = rsHeader.findIndex((h) => h.includes("attendu"));
    const cEncaisse = rsHeader.findIndex((h) => h.includes("encaiss"));
    const cReste = rsHeader.findIndex((h) => h.includes("reste"));
    const cTaux = rsHeader.findIndex((h) => h.includes("taux"));

    for (let i = rsHeaderIdx + 1; i < resumeMatrix.length; i++) {
      const row = resumeMatrix[i];
      const moisLabel = String(row[cMois] ?? "").trim();
      if (!moisLabel || moisLabel.toUpperCase() === "TOTAL") continue;
      const billingMonth = parseFrenchExcelMonth(moisLabel);
      if (!billingMonth) continue;
      const expected_xof = parseCurrency(row[cAttendu]);
      const collected_xof = parseCurrency(row[cEncaisse]);
      const remaining_xof = parseCurrency(row[cReste]);
      const rawTaux = row[cTaux];
      const recovery_rate =
        typeof rawTaux === "number"
          ? rawTaux <= 1
            ? Math.round(rawTaux * 100)
            : Math.round(rawTaux)
          : expected_xof > 0
            ? Math.round((collected_xof / expected_xof) * 100)
            : 0;
      summary_rows.push({
        month_label: moisLabel,
        billing_month: billingMonth,
        expected_xof,
        collected_xof,
        remaining_xof,
        recovery_rate,
      });
    }
  }

  const resume_expected_xof = summary_rows.reduce((s, r) => s + r.expected_xof, 0);
  const resume_paid_xof = summary_rows.reduce((s, r) => s + r.collected_xof, 0);
  const resume_remaining_xof = summary_rows.reduce((s, r) => s + r.remaining_xof, 0);
  const recomputed_expected_xof = monthly_cells.reduce((s, c) => s + c.expected_amount_xof, 0);
  const recomputed_paid_xof = monthly_cells.reduce((s, c) => s + c.paid_amount_xof, 0);
  const recomputed_remaining_xof = recomputed_expected_xof - recomputed_paid_xof;

  const discrepancies = detectDiscrepancies({
    subscribers,
    monthly_cells,
    suivi_expected_xof,
    suivi_remaining_xof,
    resume_expected_xof,
    resume_remaining_xof,
    recomputed_expected_xof,
    recomputed_remaining_xof,
    suiviRowsMeta,
  });

  return {
    file_name: fileName,
    analyzed_at: new Date().toISOString(),
    subscribers,
    monthly_cells,
    summary_rows,
    totals: {
      suivi_expected_xof,
      suivi_paid_xof,
      suivi_remaining_xof,
      resume_expected_xof,
      resume_paid_xof,
      resume_remaining_xof,
      recomputed_expected_xof,
      recomputed_paid_xof,
      recomputed_remaining_xof,
      difference_expected_xof: resume_expected_xof - suivi_expected_xof,
      difference_remaining_xof: resume_remaining_xof - suivi_remaining_xof,
    },
    discrepancies,
    raw_snapshot: {
      abonnes_count: subscribers.length,
      suivi_rows_count: suiviRowsMeta.length,
      resume_rows_count: summary_rows.length,
      months_covered: monthCols.map((m) => m.billingMonth),
    },
  };
}

function detectDiscrepancies(params: {
  subscribers: ExcelSubscriberRow[];
  monthly_cells: ExcelMonthlyCell[];
  suivi_expected_xof: number;
  suivi_remaining_xof: number;
  resume_expected_xof: number;
  resume_remaining_xof: number;
  recomputed_expected_xof: number;
  recomputed_remaining_xof: number;
  suiviRowsMeta: Array<{
    numero: number;
    nom: string;
    totalDuFeuille: number;
    resteAPayerFeuille: number;
    montantMensuel: number;
  }>;
}): ExcelDiscrepancy[] {
  const list: ExcelDiscrepancy[] = [];
  let idx = 1;

  // 1. Écart global Suivi Mensuel vs Résumé
  if (
    params.suivi_expected_xof !== params.resume_expected_xof ||
    params.suivi_remaining_xof !== params.resume_remaining_xof
  ) {
    list.push({
      id: `disc-${idx++}`,
      severity: "error",
      category: "total_mismatch",
      title: "Écart global entre « Suivi Mensuel » et « Résumé »",
      description: `Le total dû affiché dans « Suivi Mensuel » (${params.suivi_expected_xof.toLocaleString("fr-FR")} FCFA, reste ${params.suivi_remaining_xof.toLocaleString("fr-FR")} FCFA) diffère de la feuille « Résumé » (${params.resume_expected_xof.toLocaleString("fr-FR")} FCFA, reste ${params.resume_remaining_xof.toLocaleString("fr-FR")} FCFA). Le recalcul cellule par cellule confirme ${params.recomputed_expected_xof.toLocaleString("fr-FR")} FCFA attendus.`,
      suivi_value: params.suivi_expected_xof,
      resume_value: params.resume_expected_xof,
      recommendation:
        "Utiliser les mensualités recalculées individuellement par client et par mois (sans choisir arbitrairement un total global) et conserver la copie brute des deux feuilles.",
    });
  }

  // 2. Formule absente ou incohérence ligne par ligne dans Suivi Mensuel
  for (const row of params.suiviRowsMeta) {
    const cells = params.monthly_cells.filter((c) => c.subscriber_number === row.numero);
    const recomputedDue = cells.reduce((s, c) => s + c.expected_amount_xof, 0);
    const recomputedPaid = cells.reduce((s, c) => s + c.paid_amount_xof, 0);
    const recomputedRem = recomputedDue - recomputedPaid;
    if (row.totalDuFeuille !== recomputedDue || row.resteAPayerFeuille !== recomputedRem) {
      list.push({
        id: `disc-${idx++}`,
        severity: "error",
        category: "formula_missing",
        subscriber_name: row.nom,
        title: `Formule manquante ou écart de total pour ${row.nom}`,
        description: `Dans « Suivi Mensuel », le Total dû affiché est ${row.totalDuFeuille.toLocaleString("fr-FR")} FCFA (reste ${row.resteAPayerFeuille.toLocaleString("fr-FR")} FCFA), alors que les cellules mensuelles non-N/A totalisent ${recomputedDue.toLocaleString("fr-FR")} FCFA attendus, ${recomputedPaid.toLocaleString("fr-FR")} FCFA payés et ${recomputedRem.toLocaleString("fr-FR")} FCFA restants.`,
        suivi_value: row.totalDuFeuille,
        resume_value: recomputedDue,
        recommendation: `Importer les mensualités individuelles de ${row.nom} afin que son solde réel (${recomputedRem.toLocaleString("fr-FR")} FCFA) soit exact.`,
      });
    }
  }

  // 3. Écarts de date de début entre Abonnés et Suivi Mensuel
  for (const sub of params.subscribers) {
    if (sub.start_date_suivi && sub.start_date_abonnes !== sub.start_date_suivi) {
      list.push({
        id: `disc-${idx++}`,
        severity: "warning",
        category: "start_date_mismatch",
        subscriber_name: sub.full_name,
        title: `Date de début différente entre « Abonnés » et « Suivi Mensuel » (${sub.full_name})`,
        description: `Feuille « Abonnés » : ${sub.start_date_abonnes} — Feuille « Suivi Mensuel » : ${sub.start_date_suivi}.`,
        suivi_value: sub.start_date_suivi,
        resume_value: sub.start_date_abonnes,
        recommendation:
          "La fiche abonné conserve la date de la feuille « Abonnés » et note la date « Suivi Mensuel » ; les mois marqués N/A dans l'historique restent N/A.",
      });
    }
  }

  // 4. Cellules vides (traitées comme exigibles dans Excel)
  const blanksByMonth = new Map<string, string[]>();
  for (const cell of params.monthly_cells) {
    if (cell.raw_status.trim() === "") {
      const arr = blanksByMonth.get(cell.billing_month) ?? [];
      arr.push(cell.subscriber_name);
      blanksByMonth.set(cell.billing_month, arr);
    }
  }
  for (const [month, names] of blanksByMonth.entries()) {
    list.push({
      id: `disc-${idx++}`,
      severity: "info",
      category: "blank_cell",
      billing_month: month,
      title: `${names.length} cellule(s) vide(s) sur ${formatMonthShort(month)}`,
      description: `Dans Excel, les cellules vides de ${formatMonthShort(month)} (${names.join(", ")}) sont comptabilisées comme « Non payé » par les formules <> "N/A".`,
      recommendation:
        "Importer comme mensualités « Non payé » (ou « En retard » si la date d'échéance est dépassée) afin de distinguer clairement les impayés historiques des échéances en cours.",
    });
  }

  return list;
}
