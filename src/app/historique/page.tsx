"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { AuditLog, SuspensionHistory } from "@/types/domain";
import { formatDateTimeFr, formatXof } from "@/lib/dates";

interface HistoryResponse {
  audit_logs: AuditLog[];
  suspension_history: Array<SuspensionHistory & { subscriber_name: string }>;
  import_batches: Array<{
    id: string;
    file_name: string;
    status: string;
    validated_at: string | null;
    discrepancies_count: number;
    totals: {
      recomputed_expected_xof: number;
      recomputed_paid_xof: number;
      recomputed_remaining_xof: number;
    };
  }>;
}

export default function HistoriquePage() {
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [tab, setTab] = useState<"audit" | "suspensions" | "imports">("audit");

  useEffect(() => {
    fetch("/api/history")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setData(d));
  }, []);

  return (
    <AppShell
      title="Historique & Journal d'audit"
      subtitle="Traçabilité complète des opérations financières, suspensions et imports Excel"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("audit")}
            className={`px-4 py-2 rounded-xl text-sm font-medium border ${
              tab === "audit"
                ? "bg-brand-800 text-white border-brand-800"
                : "bg-white text-slate-700 border-slate-200"
            }`}
          >
            Journal des opérations ({data?.audit_logs.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab("suspensions")}
            className={`px-4 py-2 rounded-xl text-sm font-medium border ${
              tab === "suspensions"
                ? "bg-brand-800 text-white border-brand-800"
                : "bg-white text-slate-700 border-slate-200"
            }`}
          >
            Suspensions & Réactivations ({data?.suspension_history.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab("imports")}
            className={`px-4 py-2 rounded-xl text-sm font-medium border ${
              tab === "imports"
                ? "bg-brand-800 text-white border-brand-800"
                : "bg-white text-slate-700 border-slate-200"
            }`}
          >
            Imports Excel archivés ({data?.import_batches.length ?? 0})
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          {tab === "audit" && (
            <div className="divide-y divide-slate-100">
              {(data?.audit_logs ?? []).length === 0 ? (
                <p className="p-6 text-sm text-slate-500">Aucune opération consignée.</p>
              ) : (
                data!.audit_logs.map((log) => (
                  <div key={log.id} className="p-4 flex flex-wrap justify-between gap-2">
                    <div>
                      <span className="text-xs font-mono uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600 mr-2">
                        {log.entity_type} • {log.action}
                      </span>
                      <span className="text-sm text-slate-900">{log.summary}</span>
                    </div>
                    <div className="text-xs text-slate-400">
                      {formatDateTimeFr(log.created_at)}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "suspensions" && (
            <div className="divide-y divide-slate-100">
              {(data?.suspension_history ?? []).length === 0 ? (
                <p className="p-6 text-sm text-slate-500">Aucun historique de suspension.</p>
              ) : (
                data!.suspension_history.map((h) => (
                  <div key={h.id} className="p-4 flex flex-wrap justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {h.subscriber_name} —{" "}
                        {h.action === "suspend"
                          ? "Suspension"
                          : h.action === "reactivate"
                            ? "Réactivation"
                            : "Résiliation"}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">Motif : {h.reason}</div>
                      <div className="text-[11px] text-amber-700 mt-0.5">
                        {h.network_action_note}
                      </div>
                    </div>
                    <div className="text-xs text-slate-400">
                      {formatDateTimeFr(h.effective_date)}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "imports" && (
            <div className="divide-y divide-slate-100">
              {(data?.import_batches ?? []).length === 0 ? (
                <p className="p-6 text-sm text-slate-500">Aucun import Excel validé.</p>
              ) : (
                data!.import_batches.map((b) => (
                  <div key={b.id} className="p-4 flex flex-wrap justify-between gap-3">
                    <div>
                      <div className="font-semibold text-sm text-slate-900">{b.file_name}</div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        Attendu : {formatXof(b.totals.recomputed_expected_xof)} • Encaissé :{" "}
                        {formatXof(b.totals.recomputed_paid_xof)} • Reste :{" "}
                        {formatXof(b.totals.recomputed_remaining_xof)} • {b.discrepancies_count}{" "}
                        écart(s) documenté(s)
                      </div>
                    </div>
                    <div className="text-xs text-emerald-700 font-medium">
                      Validé le {formatDateTimeFr(b.validated_at)}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
