"use client";

import { useCallback, useEffect, useState } from "react";
import { FileDown, FileSpreadsheet } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { formatMonthFull, formatXof } from "@/lib/dates";
import { MonthlyReportRow } from "@/lib/reports/exports";

interface ReportsResponse {
  periodLabel: string;
  rows: MonthlyReportRow[];
  totals: {
    expectedXof: number;
    collectedXof: number;
    remainingXof: number;
    recoveryRate: number;
  };
  availableMonths: string[];
  availableYears: string[];
}

export default function RapportsPage() {
  const [year, setYear] = useState("all");
  const [month, setMonth] = useState("all");
  const [data, setData] = useState<ReportsResponse | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (year !== "all") params.set("year", year);
    if (month !== "all") params.set("month", month);
    const res = await fetch(`/api/reports?${params.toString()}`);
    if (res.ok) {
      setData(await res.json());
    }
  }, [year, month]);

  useEffect(() => {
    load();
  }, [load]);

  const queryStr = new URLSearchParams({
    ...(year !== "all" ? { year } : {}),
    ...(month !== "all" ? { month } : {}),
  }).toString();

  return (
    <AppShell
      title="Rapports financiers"
      subtitle="Synthèses mensuelles et annuelles avec exports PDF et Excel (.xlsx)"
    >
      <div className="space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                setMonth("all");
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="all">Toutes les années</option>
              {(data?.availableYears ?? []).map((y) => (
                <option key={y} value={y}>
                  Année {y}
                </option>
              ))}
            </select>

            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="all">Tous les mois</option>
              {(data?.availableMonths ?? []).map((m) => (
                <option key={m} value={m}>
                  {formatMonthFull(m)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/reports?format=pdf${queryStr ? `&${queryStr}` : ""}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-800 text-white text-sm font-semibold hover:bg-brand-700"
            >
              <FileDown className="w-4 h-4" />
              Exporter PDF
            </a>
            <a
              href={`/api/reports?format=xlsx${queryStr ? `&${queryStr}` : ""}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Exporter Excel (.xlsx)
            </a>
          </div>
        </div>

        {data && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="text-left px-4 py-3">Mois</th>
                    <th className="text-center px-4 py-3">Abonnés facturés</th>
                    <th className="text-right px-4 py-3">Montant attendu</th>
                    <th className="text-right px-4 py-3">Montant encaissé</th>
                    <th className="text-right px-4 py-3">Reste à percevoir</th>
                    <th className="text-right px-4 py-3">Taux de recouvrement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rows.map((r) => (
                    <tr key={r.billingMonth} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{r.label}</td>
                      <td className="px-4 py-3 text-center tabular-nums">{r.subscribersCount}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatXof(r.expectedXof)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-emerald-700 font-semibold">
                        {formatXof(r.collectedXof)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-rose-700 font-semibold">
                        {formatXof(r.remainingXof)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold">
                        {r.recoveryRate}%
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-brand-50 font-bold text-brand-900 border-t-2 border-brand-200">
                    <td className="px-4 py-3.5">TOTAL ({data.periodLabel})</td>
                    <td className="px-4 py-3.5 text-center">—</td>
                    <td className="px-4 py-3.5 text-right tabular-nums">
                      {formatXof(data.totals.expectedXof)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-emerald-800">
                      {formatXof(data.totals.collectedXof)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-rose-800">
                      {formatXof(data.totals.remainingXof)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums">
                      {data.totals.recoveryRate}%
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
