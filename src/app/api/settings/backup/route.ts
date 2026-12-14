import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { generateId, readDatabase, writeDatabase } from "@/lib/db/store";
import { DatabaseState } from "@/types/domain";

export async function GET() {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const db = await readDatabase();
  const payload = {
    application: "Ma Gestion WiFi",
    exported_at: new Date().toISOString(),
    version: 1,
    data: db,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="Sauvegarde_MaGestionWiFi_${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}

export async function POST(request: NextRequest) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = (await request.json()) as { data?: DatabaseState };
    const candidate = body.data;
    if (
      !candidate ||
      !Array.isArray(candidate.subscribers) ||
      !Array.isArray(candidate.monthly_invoices) ||
      !Array.isArray(candidate.payments)
    ) {
      return NextResponse.json(
        { error: "Fichier de sauvegarde invalide ou incomplet." },
        { status: 400 }
      );
    }

    candidate.audit_logs = [
      {
        id: generateId(),
        entity_type: "system",
        entity_id: "backup_restore",
        action: "restore_backup",
        summary: `Restauration d'une sauvegarde complète (${candidate.subscribers.length} abonnés, ${candidate.monthly_invoices.length} mensualités, ${candidate.payments.length} paiements).`,
        before_data: null,
        after_data: null,
        actor_id: admin.id,
        created_at: new Date().toISOString(),
      },
      ...(candidate.audit_logs ?? []),
    ];

    await writeDatabase(candidate);
    return NextResponse.json({
      ok: true,
      subscribers: candidate.subscribers.length,
      invoices: candidate.monthly_invoices.length,
      payments: candidate.payments.length,
    });
  } catch {
    return NextResponse.json(
      { error: "Impossible de restaurer ce fichier JSON." },
      { status: 400 }
    );
  }
}
