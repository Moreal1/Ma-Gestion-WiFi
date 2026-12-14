import fs from "fs";
import path from "path";
import { readDatabase } from "../src/lib/db/store";

async function main() {
  const db = await readDatabase();
  const outDir = path.join(process.cwd(), "backups");
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outFile = path.join(outDir, `backup-ma-gestion-wifi-${stamp}.json`);
  fs.writeFileSync(
    outFile,
    JSON.stringify(
      {
        application: "Ma Gestion WiFi",
        exported_at: new Date().toISOString(),
        version: 1,
        data: db,
      },
      null,
      2
    ),
    "utf-8"
  );
  console.log(`Sauvegarde créée : ${outFile}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
