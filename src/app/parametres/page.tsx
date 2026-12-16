"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  Download,
  Upload,
  Save,
  ShieldCheck,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ExcelReconciliationReport, SubscriptionPlan } from "@/types/domain";
import { formatXof } from "@/lib/dates";

export default function ParametresPage() {
  const [tab, setTab] = useState<"plans" | "backup" | "import">("plans");

  // Import & rapprochement Excel
  const [alreadyImported, setAlreadyImported] = useState(false);
  const [report, setReport] = useState<ExcelReconciliationReport | null>(null);
  const [validating, setValidating] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);

  // Tarifs
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [planPrices, setPlanPrices] = useState<Record<string, number>>({});
  const [planNotice, setPlanNotice] = useState<string | null>(null);

  // Restauration
  const [restoreNotice, setRestoreNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [impRes, planRes] = await Promise.all([
      fetch("/api/import/excel"),
      fetch("/api/settings/plans"),
    ]);
    if (impRes.ok) {
      const impData = await impRes.json();
      setAlreadyImported(Boolean(impData.alreadyImported));
      setReport(impData.report);
    }
    if (planRes.ok) {
      const pData = await planRes.json();
      const list: SubscriptionPlan[] = pData.plans || [];
      setPlans(list);
      const map: Record<string, number> = {};
      list.forEach((p) => {
        map[p.id] = p.monthly_price_xof;
      });
      setPlanPrices(map);
    }
  }, []);

  useEffect(() => {
    loadAll();
    if (typeof window !== "undefined") {
      const urlTab = new URLSearchParams(window.location.search).get("tab");
      if (urlTab === "plans" || urlTab === "backup" || urlTab === "import") {
        setTab(urlTab);
      }
    }
  }, [loadAll]);

  const handleUploadExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportMessage(null);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/import/excel", { method: "POST", body: fd });
    const data = await res.json();
    if (res.ok && data.report) {
      setReport(data.report);
      setImportMessage(
        `Fichier « ${file.name} » analysé. Vérifiez les écarts ci-dessous avant de valider l'importation.`
      );
    } else {
      setImportMessage(data.error || "Erreur d'analyse du fichier Excel.");
    }
  };

  const handleValidateImport = async () => {
    if (!report) return;
    setValidating(true);
    setImportMessage(null);
    const res = await fetch("/api/import/excel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "validate", report }),
    });
    const data = await res.json();
    setValidating(false);
    if (res.ok) {
      setAlreadyImported(true);
      setImportMessage(
        `Importation validée ! ${data.importedSubscribers} abonné(s) et ${data.importedInvoices} mensualité(s) importés. Copie brute archivée dans excel_import_batches.`
      );
    } else {
      setImportMessage(data.error || "Erreur lors de la validation.");
    }
  };

  const handleSavePlan = async (planId: string) => {
    setPlanNotice(null);
    const res = await fetch("/api/settings/plans", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        plan_id: planId,
        monthly_price_xof: planPrices[planId],
        apply_to_active_subscribers: true,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setPlanNotice(
        `Tarif « ${data.plan.name} » mis à jour à ${formatXof(data.plan.monthly_price_xof)} (${data.affectedSubscribers} abonné(s) actif(s) mis à jour pour les futures mensualités ; les anciennes mensualités restent strictement intactes).`
      );
      loadAll();
    } else {
      setPlanNotice(data.error || "Erreur lors de la mise à jour.");
    }
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreNotice(null);
    const text = await file.text();
    const res = await fetch("/api/settings/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: text,
    });
    const data = await res.json();
    if (res.ok) {
      setRestoreNotice(
        `Restauration réussie : ${data.subscribers} abonnés, ${data.invoices} mensualités, ${data.payments} paiements.`
      );
      loadAll();
    } else {
      setRestoreNotice(data.error || "Échec de la restauration.");
    }
  };

  return (
    <AppShell
      title="Paramètres"
      subtitle="Tarifs des offres, sauvegardes de la base de données intégrée et archive Excel"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("plans")}
            className={`px-4 py-2 rounded-xl text-sm font-medium border ${
              tab === "plans"
                ? "bg-brand-800 text-white border-brand-800"
                : "bg-white text-slate-700 border-slate-200"
            }`}
          >
            1. Tarifs des offres
          </button>
          <button
            type="button"
            onClick={() => setTab("backup")}
            className={`px-4 py-2 rounded-xl text-sm font-medium border ${
              tab === "backup"
                ? "bg-brand-800 text-white border-brand-800"
                : "bg-white text-slate-700 border-slate-200"
            }`}
          >
            2. Sauvegarde & Restauration
          </button>
          <button
            type="button"
            onClick={() => setTab("import")}
            className={`px-4 py-2 rounded-xl text-sm font-medium border ${
              tab === "import"
                ? "bg-brand-800 text-white border-brand-800"
                : "bg-white text-slate-700 border-slate-200"
            }`}
          >
            3. Archive Excel initiale
          </button>
        </div>

        {/* TAB 1 : CONTRÔLE ET RAPPROCHEMENT EXCEL */}
        {tab === "import" && report && (
          <div className="space-y-5">
            {importMessage && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-900">
                {importMessage}
              </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="w-7 h-7 text-brand-800" />
                  <div>
                    <h2 className="font-bold text-slate-900">
                      Écran de contrôle avant importation — {report.file_name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {report.subscribers.length} abonnés détectés •{" "}
                      {report.raw_snapshot.months_covered.length} mois (Sept-25 à Déc-26) •{" "}
                      {report.discrepancies.length} point(s) de contrôle détecté(s)
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Charger un autre .xlsx
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      onChange={handleUploadExcel}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={handleValidateImport}
                    disabled={validating}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-800 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {validating
                      ? "Validation en cours..."
                      : alreadyImported
                        ? "Re-valider / Compléter l'import"
                        : "Valider et importer définitivement"}
                  </button>
                </div>
              </div>

              {alreadyImported && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Ce classeur a déjà été validé et importé dans la base. Les données existantes sont
                  protégées contre les doublons.
                </div>
              )}

              {/* Comparaison chiffrée Suivi Mensuel vs Résumé vs Recalculé */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
                  <div className="text-xs font-semibold text-slate-500 uppercase">
                    Feuille « Suivi Mensuel » (affiché)
                  </div>
                  <div className="mt-2 space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span>Total dû :</span>
                      <strong className="tabular-nums">
                        {formatXof(report.totals.suivi_expected_xof)}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Total payé :</span>
                      <strong className="tabular-nums text-emerald-700">
                        {formatXof(report.totals.suivi_paid_xof)}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Reste à payer :</span>
                      <strong className="tabular-nums text-rose-700">
                        {formatXof(report.totals.suivi_remaining_xof)}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
                  <div className="text-xs font-semibold text-slate-500 uppercase">
                    Feuille « Résumé » (affiché)
                  </div>
                  <div className="mt-2 space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span>Montant attendu :</span>
                      <strong className="tabular-nums">
                        {formatXof(report.totals.resume_expected_xof)}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Montant encaissé :</span>
                      <strong className="tabular-nums text-emerald-700">
                        {formatXof(report.totals.resume_paid_xof)}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Reste à percevoir :</span>
                      <strong className="tabular-nums text-rose-700">
                        {formatXof(report.totals.resume_remaining_xof)}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-brand-200 p-4 bg-brand-50">
                  <div className="text-xs font-semibold text-brand-800 uppercase">
                    Recalcul cellule par cellule (cible)
                  </div>
                  <div className="mt-2 space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span>Attendu recalculé :</span>
                      <strong className="tabular-nums">
                        {formatXof(report.totals.recomputed_expected_xof)}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Payé recalculé :</span>
                      <strong className="tabular-nums text-emerald-700">
                        {formatXof(report.totals.recomputed_paid_xof)}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Écart détecté :</span>
                      <strong className="tabular-nums text-amber-800">
                        +{formatXof(report.totals.difference_expected_xof)}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Liste des écarts et incohérences */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                Écarts et incohérences détectés ({report.discrepancies.length})
              </h3>
              <div className="space-y-3">
                {report.discrepancies.map((d) => (
                  <div
                    key={d.id}
                    className={`rounded-xl border p-4 text-sm ${
                      d.severity === "error"
                        ? "border-rose-200 bg-rose-50/70"
                        : d.severity === "warning"
                          ? "border-amber-200 bg-amber-50/70"
                          : "border-blue-200 bg-blue-50/60"
                    }`}
                  >
                    <div className="font-semibold text-slate-900">{d.title}</div>
                    <p className="text-xs text-slate-700 mt-1">{d.description}</p>
                    <p className="text-xs text-slate-600 mt-1.5">
                      <strong>Traitement prévu :</strong> {d.recommendation}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Aperçu des 15 abonnés détectés */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100">
                <h3 className="font-semibold text-slate-900">
                  Abonnés détectés ({report.subscribers.length})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="text-left px-4 py-2.5">N°</th>
                      <th className="text-left px-4 py-2.5">Nom exact</th>
                      <th className="text-left px-4 py-2.5">Type</th>
                      <th className="text-right px-4 py-2.5">Tarif</th>
                      <th className="text-left px-4 py-2.5">Début / Jour</th>
                      <th className="text-left px-4 py-2.5">IP WAN / Routeur</th>
                      <th className="text-left px-4 py-2.5">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.subscribers.map((s) => (
                      <tr key={s.subscriber_number}>
                        <td className="px-4 py-2.5 font-medium">{s.subscriber_number}</td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{s.full_name}</td>
                        <td className="px-4 py-2.5">{s.subscription_type}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {formatXof(s.monthly_rate_xof)}
                        </td>
                        <td className="px-4 py-2.5">
                          {s.start_date_abonnes} (J{s.billing_day})
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs">{s.wan_ip}</td>
                        <td className="px-4 py-2.5">
                          {s.status === "suspended" ? "Suspendu" : "Actif"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2 : TARIFS DES OFFRES */}
        {tab === "plans" && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div>
              <h2 className="font-bold text-slate-900">Tarifs des abonnements</h2>
              <p className="text-xs text-slate-500 mt-1">
                Garantie métier : toute modification de tarif s&apos;applique uniquement aux
                prochaines mensualités générées et ne modifie jamais rétroactivement les anciennes
                mensualités.
              </p>
            </div>

            {planNotice && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
                {planNotice}
              </div>
            )}

            <div className="divide-y divide-slate-100">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className="py-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-xs text-slate-500">{p.description}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      value={planPrices[p.id] ?? p.monthly_price_xof}
                      onChange={(e) =>
                        setPlanPrices({ ...planPrices, [p.id]: Number(e.target.value) })
                      }
                      className="w-32 rounded-lg border border-slate-300 px-3 py-2 text-sm text-right font-semibold tabular-nums"
                    />
                    <span className="text-xs text-slate-500">FCFA</span>
                    <button
                      type="button"
                      onClick={() => handleSavePlan(p.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-800 text-white text-xs font-semibold hover:bg-brand-700"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Enregistrer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3 : SAUVEGARDE & RESTAURATION */}
        {tab === "backup" && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-6 h-6 text-brand-800 shrink-0 mt-0.5" />
              <div>
                <h2 className="font-bold text-slate-900">Sauvegarde et restauration des données</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Exportez régulièrement une copie complète (JSON) de la base de données (abonnés,
                  mensualités, paiements, répartitions, suspensions et journal d&apos;audit).
                </p>
              </div>
            </div>

            {restoreNotice && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-900">
                {restoreNotice}
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <a
                href="/api/settings/backup"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-800 text-white text-sm font-semibold hover:bg-brand-700"
              >
                <Download className="w-4 h-4" />
                Télécharger une sauvegarde complète (.json)
              </a>

              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 cursor-pointer">
                <Upload className="w-4 h-4" />
                Restaurer depuis un fichier .json
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleRestoreJson}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
