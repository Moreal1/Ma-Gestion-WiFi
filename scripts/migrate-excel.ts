import fs from "fs";
import path from "path";
import {
  buildOfficialReconciliationReport,
  parseUploadedExcelBuffer,
} from "../src/lib/excel/parser";
import { validateAndImportExcel } from "../src/lib/services/billing";

async function main() {
  const args = process.argv.slice(2);
  const fileArg = args.find((a) => !a.startsWith("--"));
  const apply = args.includes("--apply");

  const report = fileArg
    ? parseUploadedExcelBuffer(
        fs.readFileSync(path.resolve(fileArg)),
        path.basename(fileArg)
      )
    : buildOfficialReconciliationReport();

  console.log("=== RAPPORT DE RAPPROCHEMENT EXCEL — MA GESTION WIFI ===");
  console.log(`Fichier : ${report.file_name}`);
  console.log(`Abonnés détectés : ${report.subscribers.length}`);
  console.log(`Mois couverts : ${report.raw_snapshot.months_covered.join(", ")}`);
  console.log("");
  console.log("Totaux Suivi Mensuel (affiché) :", {
    attendu: report.totals.suivi_expected_xof,
    paye: report.totals.suivi_paid_xof,
    reste: report.totals.suivi_remaining_xof,
  });
  console.log("Totaux Résumé (affiché)        :", {
    attendu: report.totals.resume_expected_xof,
    paye: report.totals.resume_paid_xof,
    reste: report.totals.resume_remaining_xof,
  });
  console.log("Totaux Recalculés (cible)      :", {
    attendu: report.totals.recomputed_expected_xof,
    paye: report.totals.recomputed_paid_xof,
    reste: report.totals.recomputed_remaining_xof,
  });
  console.log(`\nÉcarts détectés (${report.discrepancies.length}) :`);
  for (const d of report.discrepancies) {
    console.log(`- [${d.severity.toUpperCase()}] ${d.title}\n  ${d.description}`);
  }

  if (apply) {
    const res = await validateAndImportExcel(report, "admin-singleton-1");
    console.log(
      `\nIMPORT VALIDÉ : ${res.importedSubscribers} abonné(s), ${res.importedInvoices} mensualité(s). Batch ID : ${res.batch.id}`
    );
  } else {
    console.log(
      "\nMode contrôle uniquement (aucune écriture). Relancez avec --apply ou validez depuis l'écran Paramètres > Importation Excel."
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
