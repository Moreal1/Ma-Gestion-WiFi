import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { readDatabase } from "@/lib/db/store";
import { updateSubscriber } from "@/lib/services/billing";

const patchSchema = z.object({
  full_name: z.string().min(2).optional(),
  phone: z.string().optional(),
  plan_id: z.string().nullable().optional(),
  subscription_type: z.enum(["Maison", "Routeur partagé", "Autre"]).optional(),
  monthly_rate_xof: z.coerce.number().int().min(0).optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  billing_day: z.coerce.number().int().min(1).max(31).optional(),
  address: z.string().optional(),
  wan_ip: z.string().optional(),
  router_equipment: z.string().optional(),
  network_note: z.string().optional(),
  notes: z.string().optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const db = await readDatabase();
  const subscriber = db.subscribers.find((s) => s.id === id);
  if (!subscriber) {
    return NextResponse.json({ error: "Abonné introuvable." }, { status: 404 });
  }

  const invoices = db.monthly_invoices
    .filter((i) => i.subscriber_id === id)
    .sort((a, b) => b.billing_month.localeCompare(a.billing_month));

  const payments = db.payments
    .filter((p) => p.subscriber_id === id)
    .sort((a, b) => (b.payment_date || b.created_at).localeCompare(a.payment_date || a.created_at))
    .map((p) => ({
      ...p,
      allocations: db.payment_allocations
        .filter((a) => a.payment_id === p.id)
        .map((a) => ({
          ...a,
          billing_month:
            db.monthly_invoices.find((i) => i.id === a.invoice_id)?.billing_month ?? "",
        })),
    }));

  const suspensions = db.suspension_history
    .filter((h) => h.subscriber_id === id)
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date));

  const subscriptions = db.subscriptions
    .filter((sr) => sr.subscriber_id === id)
    .sort((a, b) => b.effective_from.localeCompare(a.effective_from));

  return NextResponse.json({
    subscriber,
    invoices,
    payments,
    suspensions,
    subscriptions,
    plans: db.subscription_plans,
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  try {
    const body = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Données invalides." },
        { status: 400 }
      );
    }
    const updated = await updateSubscriber(id, parsed.data, admin.id);
    return NextResponse.json({ subscriber: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de mise à jour." },
      { status: 400 }
    );
  }
}
