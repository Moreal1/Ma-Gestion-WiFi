import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import {
  createExpense,
  deleteExpense,
  getProfitabilityOverview,
} from "@/lib/services/billing";

const createExpenseSchema = z.object({
  label: z.string().min(2, "Le libellé du frais est requis."),
  category: z.enum(["starlink", "materiel", "maintenance", "autre"]),
  billing_month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .nullable()
    .optional(),
  expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date au format YYYY-MM-DD."),
  quantity: z.coerce.number().int().min(1).default(1),
  unit_price_xof: z.coerce.number().int().min(0),
  notes: z.string().optional().default(""),
});

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const year = searchParams.get("year") || "all";
  const data = await getProfitabilityOverview(year);
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const parsed = createExpenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Données de frais invalides." },
        { status: 400 }
      );
    }

    const expense = await createExpense(parsed.data, admin.id);
    return NextResponse.json({ expense }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur lors de l'ajout du frais." },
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
    return NextResponse.json({ error: "ID du frais requis." }, { status: 400 });
  }

  const removed = await deleteExpense(id, admin.id);
  if (!removed) {
    return NextResponse.json({ error: "Frais introuvable." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
