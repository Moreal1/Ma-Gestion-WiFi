import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { changeSubscriberStatus } from "@/lib/services/billing";

const statusSchema = z.object({
  action: z.enum(["suspend", "reactivate", "cancel", "archive"]),
  reason: z.string().optional().default(""),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  try {
    const body = await request.json();
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Action invalide." },
        { status: 400 }
      );
    }
    const result = await changeSubscriberStatus(
      id,
      parsed.data.action,
      parsed.data.reason,
      admin.id
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de changement de statut." },
      { status: 400 }
    );
  }
}
