import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { readDatabase, writeDatabase } from "@/lib/db/store";
import { generateMonthlyInvoices, refreshOverdueStatuses } from "@/lib/services/billing";
import { getDakarTodayISO } from "@/lib/dates";

const generateSchema = z.object({
  billing_month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Format YYYY-MM requis."),
});

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const db = await readDatabase();
  const todayISO = getDakarTodayISO();
  if (refreshOverdueStatuses(db.monthly_invoices, todayISO, db.subscribers)) {
    await writeDatabase(db);
  }

  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month") || "all";
  const status = searchParams.get("status") || "all";
  const subscriberId = searchParams.get("subscriber_id") || "all";

  const subMap = new Map(db.subscribers.map((s) => [s.id, s]));

  let invoices = db.monthly_invoices.map((inv) => {
    const sub = subMap.get(inv.subscriber_id);
    return {
      ...inv,
      subscriber_name: sub?.full_name ?? "Inconnu",
      subscriber_number: sub?.subscriber_number ?? 0,
      subscriber_type: sub?.subscription_type ?? "Maison",
      subscriber_status: sub?.status ?? "active",
    };
  });

  if (month !== "all") {
    invoices = invoices.filter((i) => i.billing_month === month);
  }
  if (status !== "all") {
    invoices = invoices.filter((i) => i.status === status);
  }
  if (subscriberId !== "all") {
    invoices = invoices.filter((i) => i.subscriber_id === subscriberId);
  }

  invoices.sort((a, b) =>
    b.billing_month.localeCompare(a.billing_month) || a.subscriber_number - b.subscriber_number
  );

  const months = Array.from(new Set(db.monthly_invoices.map((i) => i.billing_month))).sort((a, b) =>
    b.localeCompare(a)
  );

  return NextResponse.json({ invoices, months });
}

export async function POST(request: NextRequest) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const parsed = generateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Mois invalide." },
        { status: 400 }
      );
    }
    const result = await generateMonthlyInvoices(parsed.data.billing_month, admin.id);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur génération mensualités." },
      { status: 400 }
    );
  }
}
