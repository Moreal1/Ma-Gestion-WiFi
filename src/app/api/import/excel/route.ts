import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { readDatabase } from "@/lib/db/store";
import {
  buildOfficialReconciliationReport,
  parseUploadedExcelBuffer,
} from "@/lib/excel/parser";
import { validateAndImportExcel } from "@/lib/services/billing";
import { ExcelReconciliationReport } from "@/types/domain";

/**
 * GET /api/import/excel
 * Retourne l'écran de contrôle / rapprochement du classeur officiel avant validation.
 */
export async function GET() {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const db = await readDatabase();
  const report = buildOfficialReconciliationReport();

  return NextResponse.json({
    alreadyImported: db.excel_import_batches.some((b) => b.status === "validated"),
    existingSubscribersCount: db.subscribers.length,
    report,
  });
}

/**
 * POST /api/import/excel
 * - multipart/form-data avec un fichier .xlsx -> analyse et retourne le rapport de contrôle (sans importer)
 * - application/json avec { action: "validate", report } -> valide et importe définitivement
 */
export async function POST(request: NextRequest) {
  const { admin, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    try {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { error: "Veuillez sélectionner un fichier .xlsx." },
          { status: 400 }
        );
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const report = parseUploadedExcelBuffer(buffer, file.name);
      return NextResponse.json({ report });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Impossible d'analyser ce fichier Excel.",
        },
        { status: 400 }
      );
    }
  }

  try {
    const body = (await request.json()) as {
      action?: string;
      report?: ExcelReconciliationReport;
    };

    if (body.action === "validate") {
      const reportToImport = body.report || buildOfficialReconciliationReport();
      const result = await validateAndImportExcel(reportToImport, admin.id);
      return NextResponse.json(result, { status: 201 });
    }

    return NextResponse.json({ error: "Action non reconnue." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erreur lors de l'importation Excel.",
      },
      { status: 400 }
    );
  }
}
