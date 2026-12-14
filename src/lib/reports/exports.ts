import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import {
  MonthlyInvoice,
  Payment,
  PaymentAllocation,
  PaymentMethod,
  Subscriber,
} from "@/types/domain";
import {
  formatDateFr,
  formatDateTimeFr,
  formatMonthFull,
  formatMonthShort,
  formatXof,
} from "@/lib/dates";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  wave: "Wave",
  orange_money: "Orange Money",
  cash: "Espèces",
  bank_transfer: "Virement bancaire",
  other: "Autre",
  unknown: "Inconnu (historique Excel)",
};

export function buildPaymentReceiptPdf(params: {
  payment: Payment;
  subscriber: Subscriber;
  allocations: Array<{ allocation: PaymentAllocation; invoice: MonthlyInvoice }>;
  totalSubscriberRemainingXof: number;
}): Buffer {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const { payment, subscriber, allocations, totalSubscriberRemainingXof } = params;

  // Bandeau d'en-tête
  doc.setFillColor(31, 78, 120);
  doc.rect(0, 0, 210, 34, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("Ma Gestion WiFi", 16, 16);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Gestion des abonnements Internet Starlink — Reçu de paiement officiel", 16, 24);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(`Reçu N° : ${payment.receipt_number}`, 194, 16, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Date : ${formatDateTimeFr(payment.payment_date || payment.created_at)}`, 194, 24, {
    align: "right",
  });

  // Bloc Client & Paiement
  doc.setTextColor(20, 30, 45);
  doc.setFillColor(245, 248, 252);
  doc.roundedRect(16, 42, 178, 42, 3, 3, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Informations de l'abonné", 22, 51);
  doc.text("Détails du règlement", 112, 51);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Client : ${subscriber.full_name}`, 22, 59);
  doc.text(`Offre : ${subscriber.subscription_type}`, 22, 66);
  doc.text(`Téléphone : ${subscriber.phone || "Non renseigné"}`, 22, 73);
  doc.text(`IP WAN / Routeur : ${subscriber.wan_ip || subscriber.router_equipment || "—"}`, 22, 80);

  doc.text(`Montant encaissé : ${formatXof(payment.amount_xof)}`, 112, 59);
  doc.text(`Moyen : ${PAYMENT_METHOD_LABELS[payment.payment_method]}`, 112, 66);
  doc.text(`Référence : ${payment.reference || "Aucune"}`, 112, 73);
  doc.text(
    `Période(s) : ${allocations.map((a) => formatMonthShort(a.invoice.billing_month)).join(", ")}`,
    112,
    80
  );

  // Tableau de ventilation
  const tableRows = allocations.map(({ allocation, invoice }) => [
    formatMonthFull(invoice.billing_month),
    formatDateFr(invoice.due_date),
    formatXof(invoice.expected_amount_xof),
    formatXof(allocation.amount_xof),
    formatXof(invoice.balance_xof),
  ]);

  autoTable(doc, {
    startY: 94,
    head: [["Période concernée", "Échéance", "Montant attendu", "Montant affecté", "Solde restant"]],
    body: tableRows,
    headStyles: { fillColor: [31, 78, 120], textColor: 255, fontStyle: "bold" },
    styles: { fontSize: 10, cellPadding: 4 },
    margin: { left: 16, right: 16 },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 140;

  // Synthèse solde
  doc.setFillColor(239, 246, 255);
  doc.roundedRect(16, finalY + 8, 178, 24, 3, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(31, 78, 120);
  doc.text(`TOTAL ENCAISSÉ : ${formatXof(payment.amount_xof)}`, 22, finalY + 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(50, 60, 75);
  doc.text(
    `Solde total restant du client (toutes mensualités confondues) : ${formatXof(totalSubscriberRemainingXof)}`,
    22,
    finalY + 26
  );

  if (payment.notes) {
    doc.setFontSize(9);
    doc.text(`Notes : ${payment.notes}`, 16, finalY + 42);
  }

  // Pied de page
  doc.setFontSize(8);
  doc.setTextColor(120, 130, 145);
  doc.text(
    "Ma Gestion WiFi — Document généré automatiquement. Conservez ce reçu comme preuve de paiement.",
    105,
    284,
    { align: "center" }
  );

  const arrayBuffer = doc.output("arraybuffer");
  return Buffer.from(arrayBuffer);
}

export interface MonthlyReportRow {
  billingMonth: string;
  label: string;
  subscribersCount: number;
  expectedXof: number;
  collectedXof: number;
  remainingXof: number;
  recoveryRate: number;
}

export function buildFinancialReportPdf(params: {
  title: string;
  periodLabel: string;
  rows: MonthlyReportRow[];
  totals: {
    expectedXof: number;
    collectedXof: number;
    remainingXof: number;
    recoveryRate: number;
  };
}): Buffer {
  const doc = new jsPDF({ unit: "mm", format: "a4" });

  doc.setFillColor(31, 78, 120);
  doc.rect(0, 0, 210, 30, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Ma Gestion WiFi", 16, 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`${params.title} — ${params.periodLabel}`, 16, 22);

  doc.setTextColor(20, 30, 45);
  doc.setFontSize(10);
  doc.text(
    `Attendu : ${formatXof(params.totals.expectedXof)}   |   Encaissé : ${formatXof(params.totals.collectedXof)}   |   Reste : ${formatXof(params.totals.remainingXof)}   |   Recouvrement : ${params.totals.recoveryRate}%`,
    16,
    40
  );

  autoTable(doc, {
    startY: 48,
    head: [["Mois", "Abonnés facturés", "Attendu", "Encaissé", "Reste à percevoir", "Taux"]],
    body: [
      ...params.rows.map((r) => [
        r.label,
        String(r.subscribersCount),
        formatXof(r.expectedXof),
        formatXof(r.collectedXof),
        formatXof(r.remainingXof),
        `${r.recoveryRate}%`,
      ]),
      [
        "TOTAL",
        "—",
        formatXof(params.totals.expectedXof),
        formatXof(params.totals.collectedXof),
        formatXof(params.totals.remainingXof),
        `${params.totals.recoveryRate}%`,
      ],
    ],
    headStyles: { fillColor: [31, 78, 120], textColor: 255 },
    styles: { fontSize: 9, cellPadding: 3 },
    margin: { left: 14, right: 14 },
  });

  const arrayBuffer = doc.output("arraybuffer");
  return Buffer.from(arrayBuffer);
}

export function buildFinancialReportExcel(params: {
  rows: MonthlyReportRow[];
  subscribers: Subscriber[];
  payments: Array<{ payment: Payment; subscriberName: string }>;
}): Buffer {
  const wb = XLSX.utils.book_new();

  const summarySheet = XLSX.utils.json_to_sheet(
    params.rows.map((r) => ({
      Mois: r.label,
      "Période (YYYY-MM)": r.billingMonth,
      "Abonnés facturés": r.subscribersCount,
      "Montant attendu (FCFA)": r.expectedXof,
      "Montant encaissé (FCFA)": r.collectedXof,
      "Reste à percevoir (FCFA)": r.remainingXof,
      "Taux de recouvrement (%)": r.recoveryRate,
    }))
  );
  XLSX.utils.book_append_sheet(wb, summarySheet, "Résumé Financier");

  const subSheet = XLSX.utils.json_to_sheet(
    params.subscribers.map((s) => ({
      "N°": s.subscriber_number,
      "Nom de l'abonné": s.full_name,
      Téléphone: s.phone,
      Type: s.subscription_type,
      "Tarif mensuel (FCFA)": s.monthly_rate_xof,
      "Date de début": formatDateFr(s.start_date),
      "Jour de paiement": s.billing_day,
      Statut: s.status,
      "Adresse IP WAN": s.wan_ip,
      "Équipement / Routeur": s.router_equipment,
    }))
  );
  XLSX.utils.book_append_sheet(wb, subSheet, "Abonnés");

  const paySheet = XLSX.utils.json_to_sheet(
    params.payments.map(({ payment, subscriberName }) => ({
      "N° Reçu": payment.receipt_number,
      Client: subscriberName,
      "Montant (FCFA)": payment.amount_xof,
      "Moyen de paiement": PAYMENT_METHOD_LABELS[payment.payment_method],
      Référence: payment.reference,
      "Date de paiement": formatDateTimeFr(payment.payment_date || payment.created_at),
      "Origine hors-ligne": payment.synced_from_offline ? "Oui" : "Non",
    }))
  );
  XLSX.utils.book_append_sheet(wb, paySheet, "Paiements");

  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return buf;
}
