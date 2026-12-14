"use client";

import { useCallback, useEffect, useState } from "react";
import { FileDown, WifiOff, RefreshCw, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { QuickPaymentModal } from "@/components/QuickPaymentModal";
import { OfflineQueuedPayment, Payment, PaymentMethod } from "@/types/domain";
import { formatDateTimeFr, formatMonthShort, formatXof } from "@/lib/dates";
import { PAYMENT_METHOD_LABELS } from "@/lib/reports/exports";
import { getOfflineQueue, syncOfflinePayments } from "@/lib/offline/queue";

type EnrichedPayment = Payment & {
  subscriber_name: string;
  subscriber_type: string;
  allocations: Array<{ id: string; billing_month: string; amount_xof: number }>;
};

export default function PaiementsPage() {
  const [payments, setPayments] = useState<EnrichedPayment[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedPayment[]>([]);
  const [methodFilter, setMethodFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setOfflineQueue(getOfflineQueue());
    try {
      const params = new URLSearchParams();
      if (methodFilter !== "all") params.set("method", methodFilter);
      const res = await fetch(`/api/payments?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setPayments(data.payments || []);
      }
    } finally {
      setLoading(false);
    }
  }, [methodFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSyncNow = async () => {
    await syncOfflinePayments();
    load();
  };

  return (
    <AppShell
      title="Paiements"
      subtitle="Journal des encaissements, répartitions multi-mois et reçus PDF"
      onDataMutated={load}
    >
      <div className="space-y-5">
        {/* File d'attente hors connexion */}
        {offlineQueue.length > 0 && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
                <WifiOff className="w-5 h-5 text-amber-600" />
                Paiements hors connexion en attente ({offlineQueue.length}) — NON SYNCHRONISÉS
              </div>
              <button
                type="button"
                onClick={handleSyncNow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Synchroniser vers la base centrale
              </button>
            </div>
            <div className="divide-y divide-amber-200/70">
              {offlineQueue.map((item) => (
                <div key={item.idempotency_key} className="py-2 flex flex-wrap justify-between gap-2 text-xs text-amber-950">
                  <div>
                    <strong>{item.subscriber_name}</strong> —{" "}
                    {PAYMENT_METHOD_LABELS[item.payment_method as PaymentMethod]} •{" "}
                    {item.allocations.map((a) => formatMonthShort(a.billing_month)).join(", ")}
                    {item.last_error && (
                      <span className="ml-2 text-rose-700">({item.last_error})</span>
                    )}
                  </div>
                  <div className="font-bold tabular-nums">
                    {formatXof(item.amount_xof)}{" "}
                    <span className="ml-1 px-2 py-0.5 rounded bg-amber-200 text-amber-900 text-[10px]">
                      Non synchronisé
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-slate-500">Moyen :</label>
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
            >
              <option value="all">Tous les moyens</option>
              <option value="wave">Wave</option>
              <option value="orange_money">Orange Money</option>
              <option value="cash">Espèces</option>
              <option value="bank_transfer">Virement</option>
              <option value="other">Autre</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-800 text-white text-sm font-semibold hover:bg-brand-700"
          >
            <Plus className="w-4 h-4" />
            Enregistrer un paiement
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-3">N° Reçu</th>
                  <th className="text-left px-4 py-3">Date & Heure</th>
                  <th className="text-left px-4 py-3">Client</th>
                  <th className="text-left px-4 py-3">Moyen / Réf</th>
                  <th className="text-left px-4 py-3">Mensualités affectées</th>
                  <th className="text-right px-4 py-3">Montant</th>
                  <th className="text-right px-4 py-3">Reçu PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Chargement des paiements...
                    </td>
                  </tr>
                ) : payments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Aucun paiement manuel enregistré pour le moment.
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                        {p.receipt_number}
                        {p.synced_from_offline && (
                          <span className="block text-[10px] text-blue-600 font-sans">
                            Synchronisé hors-ligne
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatDateTimeFr(p.payment_date || p.created_at)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{p.subscriber_name}</td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium text-slate-800">
                          {PAYMENT_METHOD_LABELS[p.payment_method]}
                        </div>
                        {p.reference && <div className="text-slate-400">Réf: {p.reference}</div>}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {p.allocations
                          .map((a) => `${formatMonthShort(a.billing_month)} (${formatXof(a.amount_xof)})`)
                          .join(" • ")}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-700 tabular-nums">
                        {formatXof(p.amount_xof)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <a
                          href={`/api/payments/${p.id}/receipt`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-brand-800 hover:bg-slate-50"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          PDF
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <QuickPaymentModal open={modalOpen} onClose={() => setModalOpen(false)} onSuccess={load} />
    </AppShell>
  );
}
