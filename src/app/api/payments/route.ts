import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { readDatabase } from "@/lib/db/store";
import { recordPayment } from "@/lib/services/billing";

const paymentSchema = z.object({
  idempotency_key: z.string().min(6, "Clé d'idempotence requise."),
  subscriber_id: z.string().min(1, "Client requis."),
  amount_xof: z.coerce.number().int().positive("Le montant doit être positif."),
  payment_method: z.enum(["wave", "orange_money", "cash", "bank_transfer", "other"]),
  reference: z.string().optional().default(""),
  notes: z.string().optional().default(""),
  payment_date: z.string().optional(),
  synced_from_offline: z.boolean().optional().default(false),
  offline_created_at: z.string().nullable().optional(),
  allocations: z
    .array(
      z.object({
        invoice_id: z.string().min(1),
        amount_xof: z.coerce.number().int().positive(),
      })
    )
    .min(1, "Au moins une mensualité doit être affectée."),
});

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const db = await readDatabase();
  const { searchParams } = new URL(request.url);
  const subscriberId = searchParams.get("subscriber_id") || "all";
  const method = searchParams.get("method") || "all";

  const subMap = new Map(db.subscribers.map((s) => [s.id, s]));
  const invMap = new Map(db.monthly_invoices.map((i) => [i.id, i]));

  let list = db.payments.map((p) => {
    const sub = subMap.get(p.subscriber_id);
    const allocs = db.payment_allocations
      .filter((a) => a.payment_id === p.id)
      .map((a) => ({
        ...a,
        billing_month: invMap.get(a.invoice_id)?.billing_month ?? "",
      }));
    return {
      ...p,
      subscriber_name: sub?.full_name ?? "Inconnu",
      subscriber_type: sub?.subscription_type ?? "Maison",
      allocations: allocs,
    };
  });

  if (subscriberId !== "all") {
    list = list.filter((p) => p.subscriber_id === subscriberId);
  }
  if (method !== "all") {
    list = list.filter((p) => p.payment_method === method);
  }

  return NextResponse.json({ payments: list });
}

export async function POST(request: NextRequest) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const parsed = paymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Données de paiement invalides." },
        { status: 400 }
      );
    }

    const result = await recordPayment(parsed.data, admin.id);
    return NextResponse.json(result, { status: result.duplicate ? 200 : 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur lors de l'enregistrement." },
      { status: 400 }
    );
  }
}
