"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { InvoiceStatusBadge } from "@/components/StatusBadge";
import { QuickPaymentModal } from "@/components/QuickPaymentModal";
import { MonthlyInvoice } from "@/types/domain";
import { addMonths, formatDateFr, formatMonthFull, formatXof, getDakarCurrentMonth } from "@/lib/dates";

type EnrichedInvoice = MonthlyInvoice & {
  subscriber_name: string;
  subscriber_number: number;
  subscriber_type: string;
};

export default function EcheancesPage() {
  const [invoices, setInvoices] = useState<EnrichedInvoice[]>([]);
  const [months, setMonths] = useState<string[]>([]);
  const [monthFilter, setMonthFilter] = useState<string>(addMonths(getDakarCurrentMonth(), -1));
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [newMonth, setNewMonth] = useState<string>(getDakarCurrentMonth());
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [payTarget, setPayTarget] = useState<{ subId: string; invId: string } | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (monthFilter !== "all") params.set("month", monthFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    const res = await fetch(`/api/invoices?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setInvoices(data.invoices || []);
      setMonths(data.months || []);
    }
  }, [monthFilter, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerate = async () => {
    setGenerating(true);
    setNotice(null);
    const res = await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ billing_month: newMonth }),
    });
    const data = await res.json();
    setGenerating(false);
    if (res.ok) {
      setNotice(
        `Mois ${formatMonthFull(newMonth)} : ${data.created} mensualité(s) créée(s), ${data.skipped} déjà existante(s) ou non applicable(s).`
      );
      setMonthFilter(newMonth);
      load();
    } else {
      setNotice(data.error || "Erreur lors de la génération.");
    }
  };

  return (
    <AppShell
      title="Échéances & Mensualités"
      subtitle="Suivi mensuel unique par client et génération automatique des périodes"
      onDataMutated={load}
    >
      <div className="space-y-4">
        {notice && (
          <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-900">
            {notice}
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="all">Tous les mois</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {formatMonthFull(m)}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="all">Tous les statuts</option>
              <option value="paid">Payé</option>
              <option value="unpaid">Non payé</option>
              <option value="partial">Partiellement payé</option>
              <option value="overdue">En retard</option>
              <option value="not_applicable">Non applicable</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="month"
              value={newMonth}
              onChange={(e) => setNewMonth(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-800 text-white text-xs font-semibold hover:bg-brand-700 disabled:opacity-50"
            >
              <CalendarPlus className="w-4 h-4" />
              {generating ? "Génération..." : "Générer le mois"}
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-3">Client</th>
                  <th className="text-left px-4 py-3">Mois consommé</th>
                  <th className="text-left px-4 py-3">Échéance (M+1)</th>
                  <th className="text-right px-4 py-3">Attendu</th>
                  <th className="text-right px-4 py-3">Encaissé</th>
                  <th className="text-right px-4 py-3">Solde</th>
                  <th className="text-left px-4 py-3">Statut</th>
                  <th className="text-right px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      Aucune mensualité pour ce filtre.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {inv.subscriber_name}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {formatMonthFull(inv.billing_month)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{formatDateFr(inv.due_date)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatXof(inv.expected_amount_xof)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-emerald-700 font-medium">
                        {formatXof(inv.paid_amount_xof)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-bold">
                        {formatXof(inv.balance_xof)}
                      </td>
                      <td className="px-4 py-3">
                        <InvoiceStatusBadge status={inv.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {inv.balance_xof > 0 && inv.status !== "not_applicable" && (
                          <button
                            type="button"
                            onClick={() =>
                              setPayTarget({ subId: inv.subscriber_id, invId: inv.id })
                            }
                            className="text-xs font-semibold text-brand-800 hover:underline"
                          >
                            Encaisser
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <QuickPaymentModal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        preselectedSubscriberId={payTarget?.subId}
        preselectedInvoiceId={payTarget?.invId}
        onSuccess={load}
      />
    </AppShell>
  );
}
