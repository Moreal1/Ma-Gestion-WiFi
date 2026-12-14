import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { createExtraRevenue, deleteExtraRevenue } from "@/lib/services/billing";

const createRevenueSchema = z.object({
  label: z.string().min(2, "Le libellé est requis."),
  category: z.enum(["installation", "autre"]).default("installation"),
  revenue_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date au format YYYY-MM-DD."),
  quantity: z.coerce.number().int().min(1).default(1),
  unit_price_xof: z.coerce.number().int().min(0),
  notes: z.string().optional().default(""),
});

export async function POST(request: NextRequest) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const parsed = createRevenueSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Données invalides." },
        { status: 400 }
      );
    }

    const revenue = await createExtraRevenue(parsed.data, admin.id);
    return NextResponse.json({ revenue }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur lors de l'ajout." },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID requis." }, { status: 400 });
  }

  const removed = await deleteExtraRevenue(id, admin.id);
  if (!removed) {
    return NextResponse.json({ error: "Recette introuvable." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
