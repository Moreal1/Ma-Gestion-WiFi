"use client";

import { useEffect, useMemo, useState } from "react";
import { X, CheckCircle2, WifiOff, FileDown, AlertCircle } from "lucide-react";
import { PaymentMethod } from "@/types/domain";
import { formatDateFr, formatMonthFull, formatXof } from "@/lib/dates";
import {
  enqueueOfflinePayment,
  getOfflineSnapshot,
  saveOfflineSnapshot,
} from "@/lib/offline/queue";

interface SimpleSubscriber {
  id: string;
  full_name: string;
  subscription_type: string;
  monthly_rate_xof: number;
  status: string;
}

interface SimpleInvoice {
  id: string;
  subscriber_id: string;
  billing_month: string;
  due_date: string;
  expected_amount_xof: number;
  paid_amount_xof: number;
  balance_xof: number;
  status: string;
}

interface QuickPaymentModalProps {
  open: boolean;
  onClose: () => void;
  preselectedSubscriberId?: string;
  preselectedInvoiceId?: string;
  onSuccess?: () => void;
}

export function QuickPaymentModal({
  open,
  onClose,
  preselectedSubscriberId,
  preselectedInvoiceId,
  onSuccess,
}: QuickPaymentModalProps) {
  const [subscribers, setSubscribers] = useState<SimpleSubscriber[]>([]);
  const [invoices, setInvoices] = useState<SimpleInvoice[]>([]);
  const [search, setSearch] = useState("");
  const [selectedSubId, setSelectedSubId] = useState(preselectedSubscriberId || "");
  const [selectedAllocations, setSelectedAllocations] = useState<Record<string, number>>({});
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("wave");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [loadingData, setLoadingData] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successReceipt, setSuccessReceipt] = useState<{
    id: string;
    receipt_number: string;
    offline?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSuccessReceipt(null);
    setReference("");
    setNotes("");
    if (preselectedSubscriberId) setSelectedSubId(preselectedSubscriberId);

    async function load() {
      setLoadingData(true);
      try {
        const [subRes, invRes] = await Promise.all([
          fetch("/api/subscribers"),
          fetch("/api/invoices"),
        ]);
        if (subRes.ok && invRes.ok) {
          const subData = await subRes.json();
          const invData = await invRes.json();
          const subs: SimpleSubscriber[] = subData.subscribers || [];
          const unpaid: SimpleInvoice[] = (invData.invoices || []).filter(
            (i: SimpleInvoice) => i.balance_xof > 0 && i.status !== "not_applicable"
          );
          setSubscribers(subs);
          setInvoices(unpaid);
          saveOfflineSnapshot({
            updated_at: new Date().toISOString(),
            subscribers: subs.map((s) => ({
              id: s.id,
              full_name: s.full_name,
              subscription_type: s.subscription_type,
              monthly_rate_xof: s.monthly_rate_xof,
              status: s.status,
            })),
            unpaid_invoices: unpaid,
          });
        } else {
          throw new Error("Offline fallback");
        }
      } catch {
        const cached = getOfflineSnapshot();
        if (cached) {
          setSubscribers(cached.subscribers);
          setInvoices(cached.unpaid_invoices);
        }
      } finally {
        setLoadingData(false);
      }
    }
    load();
  }, [open, preselectedSubscriberId]);

  const filteredSubscribers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return subscribers;
    return subscribers.filter((s) => s.full_name.toLowerCase().includes(q));
  }, [subscribers, search]);

  const clientUnpaidInvoices = useMemo(() => {
    return invoices
      .filter((i) => i.subscriber_id === selectedSubId)
      .sort((a, b) => a.billing_month.localeCompare(b.billing_month));
  }, [invoices, selectedSubId]);

  useEffect(() => {
    if (!selectedSubId) {
      setSelectedAllocations({});
      return;
    }
    if (preselectedInvoiceId) {
      const target = clientUnpaidInvoices.find((i) => i.id === preselectedInvoiceId);
      if (target) {
        setSelectedAllocations({ [target.id]: target.balance_xof });
        return;
      }
    }
    if (clientUnpaidInvoices.length > 0) {
      const first = clientUnpaidInvoices[0];
      setSelectedAllocations({ [first.id]: first.balance_xof });
    } else {
      setSelectedAllocations({});
    }
  }, [selectedSubId, preselectedInvoiceId, clientUnpaidInvoices]);

  const totalAmount = useMemo(
    () => Object.values(selectedAllocations).reduce((s, v) => s + (Number(v) || 0), 0),
    [selectedAllocations]
  );

  const toggleInvoice = (inv: SimpleInvoice) => {
    setSelectedAllocations((prev) => {
      const copy = { ...prev };
      if (copy[inv.id] !== undefined) {
        delete copy[inv.id];
      } else {
        copy[inv.id] = inv.balance_xof;
      }
      return copy;
    });
  };

  const updateAllocationAmount = (inv: SimpleInvoice, value: number) => {
    const clamped = Math.max(0, Math.min(inv.balance_xof, Math.round(value || 0)));
    setSelectedAllocations((prev) => ({
      ...prev,
      [inv.id]: clamped,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const allocations = Object.entries(selectedAllocations)
      .filter(([, amount]) => amount > 0)
      .map(([invoice_id, amount_xof]) => ({
        invoice_id,
        billing_month:
          clientUnpaidInvoices.find((i) => i.id === invoice_id)?.billing_month || "",
        amount_xof,
      }));

    if (!selectedSubId || allocations.length === 0 || totalAmount <= 0) {
      setError("Veuillez sélectionner un client et au moins une mensualité avec un montant > 0 FCFA.");
      return;
    }

    const idempotencyKey =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? `pay-${crypto.randomUUID()}`
        : `pay-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const sub = subscribers.find((s) => s.id === selectedSubId);

    setSubmitting(true);
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        throw new TypeError("OFFLINE");
      }

      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotency_key: idempotencyKey,
          subscriber_id: selectedSubId,
          amount_xof: totalAmount,
          payment_method: paymentMethod,
          reference,
          notes,
          allocations: allocations.map(({ invoice_id, amount_xof }) => ({
            invoice_id,
            amount_xof,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erreur lors de l'enregistrement du paiement.");
        return;
      }

      setSuccessReceipt({
        id: data.payment.id,
        receipt_number: data.payment.receipt_number,
        offline: false,
      });
      onSuccess?.();
    } catch {
      // Enregistrement temporaire dans la file d'attente hors connexion
      enqueueOfflinePayment({
        idempotency_key: idempotencyKey,
        subscriber_id: selectedSubId,
        subscriber_name: sub?.full_name || "Abonné",
        amount_xof: totalAmount,
        payment_method: paymentMethod,
        reference,
        notes,
        allocations,
        offline_created_at: new Date().toISOString(),
        sync_status: "pending",
      });
      setSuccessReceipt({
        id: idempotencyKey,
        receipt_number: "EN ATTENTE DE SYNCHRONISATION",
        offline: true,
      });
      onSuccess?.();
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl border border-slate-200 overflow-hidden my-8">
        <div className="flex items-center justify-between px-6 py-4 bg-brand-800 text-white">
          <div>
            <h2 className="text-lg font-semibold">Enregistrer un paiement</h2>
            <p className="text-xs text-blue-100">
              Paiement total, partiel ou réparti sur plusieurs mensualités
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 transition"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {successReceipt ? (
          <div className="p-6 space-y-5">
            {successReceipt.offline ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex gap-3">
                <WifiOff className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-amber-900">
                    Paiement mis en file d&apos;attente hors connexion (Non synchronisé)
                  </h3>
                  <p className="text-sm text-amber-800 mt-1">
                    La connexion Starlink semble momentanément indisponible. Ce paiement est
                    enregistré temporairement sur cet appareil et <strong>n&apos;est pas encore
                    confirmé dans la base centrale</strong>. Il sera synchronisé sans doublon dès le
                    retour d&apos;Internet.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-emerald-900">
                    Paiement confirmé — Reçu {successReceipt.receipt_number}
                  </h3>
                  <p className="text-sm text-emerald-800 mt-1">
                    Les mensualités et les statistiques du tableau de bord ont été actualisées.
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-3">
              {!successReceipt.offline && (
                <a
                  href={`/api/payments/${successReceipt.id}/receipt`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-800 text-white text-sm font-medium hover:bg-brand-700"
                >
                  <FileDown className="w-4 h-4" />
                  Télécharger le reçu PDF
                </a>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                Fermer
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Étape 1 : Rechercher et sélectionner le client */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">
                1. Rechercher et sélectionner l&apos;abonné
              </label>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Taper un nom (ex: Gueye, Diop, Fary)..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
              <select
                value={selectedSubId}
                onChange={(e) => setSelectedSubId(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-brand-600 focus:outline-none"
              >
                <option value="">— Choisir un abonné —</option>
                {filteredSubscribers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.subscription_type} — {formatXof(s.monthly_rate_xof)})
                  </option>
                ))}
              </select>
            </div>

            {/* Étapes 2, 3 & 4 : Mensualités & montants */}
            {selectedSubId && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-medium text-slate-700">
                    2. Mensualité(s) concernée(s) et répartition explicite
                  </label>
                  <span className="text-xs text-slate-500">
                    {clientUnpaidInvoices.length} mensualité(s) à solder
                  </span>
                </div>

                {loadingData ? (
                  <p className="text-sm text-slate-500 py-3">Chargement des échéances...</p>
                ) : clientUnpaidInvoices.length === 0 ? (
                  <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                    Cet abonné est entièrement à jour sur toutes ses mensualités générées.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-56 overflow-y-auto">
                    {clientUnpaidInvoices.map((inv) => {
                      const checked = selectedAllocations[inv.id] !== undefined;
                      return (
                        <div
                          key={inv.id}
                          className={`p-3 flex flex-wrap items-center justify-between gap-3 ${
                            checked ? "bg-blue-50/50" : "bg-white"
                          }`}
                        >
                          <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-[180px]">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleInvoice(inv)}
                              className="w-4 h-4 rounded border-slate-300 text-brand-700"
                            />
                            <div>
                              <div className="text-sm font-medium text-slate-900">
                                {formatMonthFull(inv.billing_month)}
                              </div>
                              <div className="text-xs text-slate-500">
                                Échéance : {formatDateFr(inv.due_date)} • Attendu :{" "}
                                {formatXof(inv.expected_amount_xof)} • Solde :{" "}
                                <strong className="text-slate-800">{formatXof(inv.balance_xof)}</strong>
                              </div>
                            </div>
                          </label>
                          {checked && (
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={inv.balance_xof}
                                step={1}
                                value={selectedAllocations[inv.id]}
                                onChange={(e) =>
                                  updateAllocationAmount(inv, Number(e.target.value))
                                }
                                className="w-32 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-right tabular-nums font-semibold"
                              />
                              <span className="text-xs text-slate-500">FCFA</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Étapes 5 & 6 : Moyen de paiement + Référence */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  3. Moyen de paiement
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="wave">Wave</option>
                  <option value="orange_money">Orange Money</option>
                  <option value="cash">Espèces</option>
                  <option value="bank_transfer">Virement</option>
                  <option value="other">Autre</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  4. Référence (facultative)
                </label>
                <input
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Ex: TXN Wave / OM"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Note (facultative)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Commentaire éventuel..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {/* Récapitulatif + Confirmation */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wide">
                  Montant total à encaisser
                </div>
                <div className="text-2xl font-bold text-brand-800 tabular-nums">
                  {formatXof(totalAmount)}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-white"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting || totalAmount <= 0}
                  className="px-5 py-2.5 rounded-lg bg-brand-800 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-50"
                >
                  {submitting ? "Enregistrement..." : "Confirmer le paiement"}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
