import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { readDatabase } from "@/lib/db/store";

export async function GET() {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const db = await readDatabase();
  const subMap = new Map(db.subscribers.map((s) => [s.id, s.full_name]));

  return NextResponse.json({
    audit_logs: db.audit_logs.slice(0, 200),
    suspension_history: db.suspension_history.map((h) => ({
      ...h,
      subscriber_name: subMap.get(h.subscriber_id) ?? "Inconnu",
    })),
    import_batches: db.excel_import_batches.map((b) => ({
      id: b.id,
      file_name: b.file_name,
      status: b.status,
      validated_at: b.validated_at,
      totals: b.reconciliation_report.totals,
      discrepancies_count: b.reconciliation_report.discrepancies.length,
    })),
  });
}
