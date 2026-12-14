import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { readDatabase } from "@/lib/db/store";
import { updateSubscriptionPlanPrice } from "@/lib/services/billing";

const patchPlanSchema = z.object({
  plan_id: z.string().min(1),
  monthly_price_xof: z.coerce.number().int().min(0),
  apply_to_active_subscribers: z.boolean().optional().default(true),
});

export async function GET() {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const db = await readDatabase();
  return NextResponse.json({ plans: db.subscription_plans });
}

export async function PATCH(request: NextRequest) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const parsed = patchPlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Tarif invalide." },
        { status: 400 }
      );
    }

    const result = await updateSubscriptionPlanPrice(
      parsed.data.plan_id,
      parsed.data.monthly_price_xof,
      parsed.data.apply_to_active_subscribers,
      admin.id
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur mise à jour tarif." },
      { status: 400 }
    );
  }
}
