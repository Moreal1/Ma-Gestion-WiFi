import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { readDatabase } from "@/lib/db/store";
import { createSubscriber } from "@/lib/services/billing";

const createSubscriberSchema = z.object({
  full_name: z.string().min(2, "Le nom de l'abonné est requis."),
  phone: z.string().optional().default(""),
  plan_id: z.string().nullable().optional(),
  subscription_type: z.enum(["Maison", "Routeur partagé", "Autre"]),
  monthly_rate_xof: z.coerce.number().int().min(0),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date au format YYYY-MM-DD."),
  billing_day: z.coerce.number().int().min(1).max(31),
  address: z.string().optional().default(""),
  wan_ip: z.string().optional().default(""),
  router_equipment: z.string().optional().default(""),
  notes: z.string().optional().default(""),
});

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const db = await readDatabase();
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const status = searchParams.get("status") || "all";
  const type = searchParams.get("type") || "all";

  let list = db.subscribers.map((sub) => {
    const invs = db.monthly_invoices.filter(
      (i) => i.subscriber_id === sub.id && i.status !== "not_applicable"
    );
    const totalExpected = invs.reduce((s, i) => s + i.expected_amount_xof, 0);
    const totalPaid = invs.reduce((s, i) => s + i.paid_amount_xof, 0);
    const totalBalance = invs.reduce((s, i) => s + i.balance_xof, 0);
    const overdueCount = invs.filter(
      (i) => i.status === "overdue" && i.balance_xof > 0
    ).length;

    return {
      ...sub,
      stats: {
        totalExpected,
        totalPaid,
        totalBalance,
        overdueCount,
      },
    };
  });

  if (status !== "all") {
    list = list.filter((s) => s.status === status);
  } else {
    list = list.filter((s) => s.status !== "archived");
  }

  if (type !== "all") {
    list = list.filter((s) => s.subscription_type === type);
  }

  if (q) {
    list = list.filter(
      (s) =>
        s.full_name.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.wan_ip.toLowerCase().includes(q) ||
        s.router_equipment.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q) ||
        String(s.subscriber_number) === q
    );
  }

  list.sort((a, b) => a.subscriber_number - b.subscriber_number);
  return NextResponse.json({ subscribers: list, plans: db.subscription_plans });
}

export async function POST(request: NextRequest) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const parsed = createSubscriberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Données abonné invalides." },
        { status: 400 }
      );
    }

    const created = await createSubscriber(parsed.data, admin.id);
    return NextResponse.json({ subscriber: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur création abonné." },
      { status: 400 }
    );
  }
}
