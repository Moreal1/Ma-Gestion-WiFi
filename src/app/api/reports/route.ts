import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { readDatabase } from "@/lib/db/store";
import {
  buildFinancialReportExcel,
  buildFinancialReportPdf,
  MonthlyReportRow,
} from "@/lib/reports/exports";
import { compareBillingMonths, formatMonthFull } from "@/lib/dates";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const db = await readDatabase();
  const { searchParams } = new URL(request.url);
  const year = searchParams.get("year") || "all";
  const month = searchParams.get("month") || "all";
  const format = searchParams.get("format") || "json";

  const activeInvoices = db.monthly_invoices.filter((i) => {
    if (i.status === "not_applicable") return false;
    if (month !== "all") return i.billing_month === month;
    if (year !== "all") return i.billing_month.startsWith(year);
    return true;
  });

  const months = Array.from(new Set(activeInvoices.map((i) => i.billing_month))).sort(
    compareBillingMonths
  );

  const rows: MonthlyReportRow[] = months.map((m) => {
    const invs = activeInvoices.filter((i) => i.billing_month === m);
    const expectedXof = invs.reduce((s, i) => s + i.expected_amount_xof, 0);
    const collectedXof = invs.reduce((s, i) => s + i.paid_amount_xof, 0);
    const remainingXof = invs.reduce((s, i) => s + i.balance_xof, 0);
    const recoveryRate =
      expectedXof > 0 ? Math.round((collectedXof / expectedXof) * 100) : 0;
    return {
      billingMonth: m,
      label: formatMonthFull(m),
      subscribersCount: invs.length,
      expectedXof,
      collectedXof,
      remainingXof,
      recoveryRate,
    };
  });

  const expectedXof = rows.reduce((s, r) => s + r.expectedXof, 0);
  const collectedXof = rows.reduce((s, r) => s + r.collectedXof, 0);
  const remainingXof = rows.reduce((s, r) => s + r.remainingXof, 0);
  const recoveryRate =
    expectedXof > 0 ? Math.round((collectedXof / expectedXof) * 100) : 0;

  const periodLabel =
    month !== "all"
      ? formatMonthFull(month)
      : year !== "all"
        ? `Année ${year}`
        : "Toutes périodes";

  if (format === "pdf") {
    const pdfBuffer = buildFinancialReportPdf({
      title: "Rapport Financier",
      periodLabel,
      rows,
      totals: { expectedXof, collectedXof, remainingXof, recoveryRate },
    });
    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Rapport_MaGestionWiFi_${month !== "all" ? month : year}.pdf"`,
      },
    });
  }

  if (format === "xlsx") {
    const subMap = new Map(db.subscribers.map((s) => [s.id, s.full_name]));
    const xlsxBuffer = buildFinancialReportExcel({
      rows,
      subscribers: db.subscribers,
      payments: db.payments.map((payment) => ({
        payment,
        subscriberName: subMap.get(payment.subscriber_id) ?? "Inconnu",
      })),
    });
    return new NextResponse(new Uint8Array(xlsxBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Export_MaGestionWiFi_${month !== "all" ? month : year}.xlsx"`,
      },
    });
  }

  const allMonths = Array.from(
    new Set(
      db.monthly_invoices
        .filter((i) => i.status !== "not_applicable")
        .map((i) => i.billing_month)
    )
  ).sort(compareBillingMonths);
  const allYears = Array.from(new Set(allMonths.map((m) => m.slice(0, 4)))).sort();

  return NextResponse.json({
    periodLabel,
    rows,
    totals: { expectedXof, collectedXof, remainingXof, recoveryRate },
    availableMonths: allMonths,
    availableYears: allYears,
  });
}
