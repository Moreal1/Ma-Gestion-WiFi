"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CreditCard } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SubscriberStatusBadge } from "@/components/StatusBadge";
import { QuickPaymentModal } from "@/components/QuickPaymentModal";
import { MonthlyInvoice, Subscriber } from "@/types/domain";
import { formatDateFr, formatMonthShort, formatXof } from "@/lib/dates";

interface UnpaidRow {
  subscriber: Subscriber;
  unpaid_count: number;
  total_due_xof: number;
  historical_overdue_count: number;
  historical_overdue_xof: number;
  currently_due_count: number;
  currently_due_xof: number;
  last_payment_date: string | null;
  next_due_date: string | null;
  unpaid_invoices: MonthlyInvoice[];
}

interface UnpaidResponse {
  todayISO: string;
  total_clients_with_debt: number;
  total_historical_overdue_xof: number;
  total_currently_due_xof: number;
  total_remaining_all_xof: number;
  items: UnpaidRow[];
}

export default function ImpayesPage() {
  const [data, setData] = useState<UnpaidResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [paySubId, setPaySubId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/unpaid");
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AppShell
      title="Gestion des impayés"
      subtitle="Distinction claire entre impayés historiques échus et mensualités en cours d'échéance"
      onDataMutated={load}
    >
      <div className="space-y-5">
        {data && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-rose-200 p-5">
              <div className="text-xs font-medium text-rose-700">
                Impayés historiques / échus (échéance passée)
              </div>
              <div className="text-2xl font-bold text-rose-700 mt-1 tabular-nums">
                {formatXof(data.total_historical_overdue_xof)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-amber-200 p-5">
              <div className="text-xs font-medium text-amber-800">
                Mensualités exigibles du mois en cours (à échoir)
              </div>
              <div className="text-2xl font-bold text-amber-800 mt-1 tabular-nums">
                {formatXof(data.total_currently_due_xof)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="text-xs font-medium text-slate-600">
                Total global restant ({data.total_clients_with_debt} client(s))
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatXof(data.total_remaining_all_xof)}
              </div>
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-3">Client & Téléphone</th>
                  <th className="text-center px-4 py-3">Mois impayés</th>
                  <th className="text-right px-4 py-3">Impayés échus</th>
                  <th className="text-right px-4 py-3">Exigible en cours</th>
                  <th className="text-right px-4 py-3">Total dû</th>
                  <th className="text-left px-4 py-3">Dernier paiement / Prochaine</th>
                  <th className="text-left px-4 py-3">Statut</th>
                  <th className="text-right px-4 py-3">Régulariser</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      Calcul des impayés...
                    </td>
                  </tr>
                ) : !data || data.items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-emerald-700 font-medium">
                      Aucun impayé en cours !
                    </td>
                  </tr>
                ) : (
                  data.items.map((row) => (
                    <tr key={row.subscriber.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <Link
                          href={`/abonnes/${row.subscriber.id}`}
                          className="font-semibold text-brand-800 hover:underline"
                        >
                          {row.subscriber.full_name}
                        </Link>
                        <div className="text-xs text-slate-500">
                          {row.subscriber.phone || "Tél. non renseigné"}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Mois :{" "}
                          {row.unpaid_invoices
                            .map((i) => formatMonthShort(i.billing_month))
                            .join(", ")}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center font-semibold tabular-nums">
                        {row.unpaid_count}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-rose-700">
                        {row.historical_overdue_xof > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {formatXof(row.historical_overdue_xof)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-amber-800 font-medium">
                        {row.currently_due_xof > 0 ? formatXof(row.currently_due_xof) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                        {formatXof(row.total_due_xof)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>Dernier : {row.last_payment_date || "Aucun"}</div>
                        <div className="text-slate-400">
                          Prochaine : {formatDateFr(row.next_due_date)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <SubscriberStatusBadge status={row.subscriber.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setPaySubId(row.subscriber.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-800 text-white text-xs font-semibold hover:bg-brand-700"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          Régulariser
                        </button>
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
        open={Boolean(paySubId)}
        onClose={() => setPaySubId(null)}
        preselectedSubscriberId={paySubId || undefined}
        onSuccess={load}
      />
    </AppShell>
  );
}
