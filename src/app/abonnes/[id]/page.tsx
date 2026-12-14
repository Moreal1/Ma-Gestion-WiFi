"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  AlertTriangle,
  Wifi,
  Save,
  PauseCircle,
  PlayCircle,
  Archive,
  FileDown,
  Plus,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { InvoiceStatusBadge, SubscriberStatusBadge } from "@/components/StatusBadge";
import { QuickPaymentModal } from "@/components/QuickPaymentModal";
import {
  MonthlyInvoice,
  Payment,
  Subscriber,
  SubscriptionRecord,
  SuspensionHistory,
} from "@/types/domain";
import { formatDateFr, formatDateTimeFr, formatMonthFull, formatXof } from "@/lib/dates";
import { PAYMENT_METHOD_LABELS } from "@/lib/reports/exports";

interface DetailPayload {
  subscriber: Subscriber;
  invoices: MonthlyInvoice[];
  payments: Array<
    Payment & {
      allocations: Array<{ id: string; invoice_id: string; billing_month: string; amount_xof: number }>;
    }
  >;
  suspensions: SuspensionHistory[];
  subscriptions: SubscriptionRecord[];
}

export default function AbonneDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [data, setData] = useState<DetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Partial<Subscriber>>({});
  const [statusReason, setStatusReason] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | undefined>(undefined);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/subscribers/${id}`);
      if (res.ok) {
        const json = (await res.json()) as DetailPayload;
        setData(json);
        setForm(json.subscriber);
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch(`/api/subscribers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: form.full_name,
        phone: form.phone,
        subscription_type: form.subscription_type,
        monthly_rate_xof: Number(form.monthly_rate_xof),
        billing_day: Number(form.billing_day),
        address: form.address,
        wan_ip: form.wan_ip,
        router_equipment: form.router_equipment,
        notes: form.notes,
      }),
    });
    if (res.ok) {
      setEditing(false);
      setFeedback("Fiche abonné mise à jour (les anciennes mensualités restent inchangées).");
      load();
    }
  };

  const handleStatusChange = async (action: "suspend" | "reactivate" | "cancel" | "archive") => {
    setFeedback(null);
    const res = await fetch(`/api/subscribers/${id}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, reason: statusReason }),
    });
    if (res.ok) {
      setStatusReason("");
      setFeedback("Statut administratif mis à jour et consigné dans l'historique.");
      load();
    }
  };

  const sub = data?.subscriber;
  const totalRemaining = (data?.invoices ?? [])
    .filter((i) => i.status !== "not_applicable")
    .reduce((s, i) => s + i.balance_xof, 0);

  return (
    <AppShell
      title={sub ? sub.full_name : "Fiche abonné"}
      subtitle={sub ? `Abonné #${sub.subscriber_number} • ${sub.subscription_type}` : undefined}
      onDataMutated={load}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/abonnes"
            className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-brand-800"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour à la liste des abonnés
          </Link>
          {sub && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedInvoiceId(undefined);
                  setPayModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-800 text-white text-xs font-semibold hover:bg-brand-700"
              >
                <Plus className="w-4 h-4" />
                Enregistrer un paiement
              </button>
              <button
                type="button"
                onClick={() => setEditing(!editing)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {editing ? "Annuler l'édition" : "Modifier la fiche"}
              </button>
            </div>
          )}
        </div>

        {feedback && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
            {feedback}
          </div>
        )}

        {loading || !sub || !data ? (
          <div className="py-12 text-center text-sm text-slate-500">Chargement de la fiche...</div>
        ) : (
          <>
            {/* Distinction claire Statut Administratif vs Réseau Starlink */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-amber-900">
                <strong>Distinction Statut administratif / Connexion Starlink :</strong> Le statut
                affiché ici (<strong>{sub.status === "active" ? "Actif" : sub.status === "suspended" ? "Suspendu" : sub.status}</strong>)
                est uniquement <strong>administratif</strong>. L&apos;application ne commande pas le
                routeur Starlink et ne coupe pas Internet automatiquement. La suspension ou
                réactivation physique doit être effectuée séparément sur l&apos;installation réseau.
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Fiche d'informations */}
              <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-semibold text-slate-900">Informations de l&apos;abonné</h2>
                  <SubscriberStatusBadge status={sub.status} />
                </div>

                {editing ? (
                  <form onSubmit={handleSave} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Nom</label>
                        <input
                          value={form.full_name || ""}
                          onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Téléphone
                        </label>
                        <input
                          value={form.phone || ""}
                          onChange={(e) => setForm({ ...form, phone: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Tarif mensuel (FCFA — futures mensualités uniquement)
                        </label>
                        <input
                          type="number"
                          value={form.monthly_rate_xof ?? 0}
                          onChange={(e) =>
                            setForm({ ...form, monthly_rate_xof: Number(e.target.value) })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Jour de paiement (1-31)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={31}
                          value={form.billing_day ?? 1}
                          onChange={(e) =>
                            setForm({ ...form, billing_day: Number(e.target.value) })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Adresse IP WAN
                        </label>
                        <input
                          value={form.wan_ip || ""}
                          onChange={(e) => setForm({ ...form, wan_ip: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Routeur / Équipement
                        </label>
                        <input
                          value={form.router_equipment || ""}
                          onChange={(e) =>
                            setForm({ ...form, router_equipment: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Adresse / Localisation
                      </label>
                      <input
                        value={form.address || ""}
                        onChange={(e) => setForm({ ...form, address: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
                      <textarea
                        rows={2}
                        value={form.notes || ""}
                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-800 text-white text-sm font-semibold hover:bg-brand-700"
                    >
                      <Save className="w-4 h-4" />
                      Enregistrer les modifications
                    </button>
                  </form>
                ) : (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <InfoItem label="Téléphone" value={sub.phone || "Non renseigné"} />
                    <InfoItem label="Type d'abonnement" value={sub.subscription_type} />
                    <InfoItem label="Tarif mensuel actuel" value={formatXof(sub.monthly_rate_xof)} strong />
                    <InfoItem
                      label="Date de début / Jour de paiement"
                      value={`${formatDateFr(sub.start_date)} — Jour ${sub.billing_day}`}
                    />
                    <InfoItem
                      label="Adresse IP WAN"
                      value={sub.wan_ip || "—"}
                      icon={<Wifi className="w-3.5 h-3.5 text-brand-700" />}
                    />
                    <InfoItem label="Équipement / Routeur" value={sub.router_equipment || "—"} />
                    <InfoItem label="Adresse / Localisation" value={sub.address || "Non renseignée"} />
                    <InfoItem
                      label="Solde total restant dû"
                      value={formatXof(totalRemaining)}
                      strong
                    />
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-slate-500">Notes</dt>
                      <dd className="mt-0.5 text-slate-700">{sub.notes || "Aucune note."}</dd>
                    </div>
                  </dl>
                )}
              </div>

              {/* Gestion manuelle des suspensions */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <h2 className="font-semibold text-slate-900">Suspension / Réactivation manuelle</h2>
                <p className="text-xs text-slate-500">
                  Change uniquement le statut administratif dans l&apos;application. Pensez à agir
                  manuellement sur votre installation Starlink.
                </p>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Motif de l&apos;opération
                  </label>
                  <input
                    type="text"
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                    placeholder="Ex: Impayé 2 mois, demande client..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  {sub.status !== "suspended" ? (
                    <button
                      type="button"
                      onClick={() => handleStatusChange("suspend")}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700"
                    >
                      <PauseCircle className="w-4 h-4" />
                      Suspendre (statut administratif)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleStatusChange("reactivate")}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
                    >
                      <PlayCircle className="w-4 h-4" />
                      Réactiver l&apos;abonné
                    </button>
                  )}

                  {sub.status !== "archived" && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange("archive")}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50"
                    >
                      <Archive className="w-4 h-4" />
                      Archiver la fiche (sans supprimer l&apos;historique)
                    </button>
                  )}
                </div>

                {data.suspensions.length > 0 && (
                  <div className="pt-3 border-t border-slate-100">
                    <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">
                      Historique des suspensions
                    </h3>
                    <div className="space-y-2 max-h-44 overflow-y-auto">
                      {data.suspensions.map((h) => (
                        <div key={h.id} className="text-xs bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                          <div className="font-semibold text-slate-800">
                            {h.action === "suspend"
                              ? "Suspension"
                              : h.action === "reactivate"
                                ? "Réactivation"
                                : "Résiliation"}{" "}
                            • {formatDateTimeFr(h.effective_date)}
                          </div>
                          <div className="text-slate-600 mt-0.5">{h.reason}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Mensualités */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="font-semibold text-slate-900">
                  Historique des mensualités ({data.invoices.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="text-left px-4 py-3">Mois</th>
                      <th className="text-left px-4 py-3">Échéance</th>
                      <th className="text-right px-4 py-3">Attendu</th>
                      <th className="text-right px-4 py-3">Encaissé</th>
                      <th className="text-right px-4 py-3">Solde</th>
                      <th className="text-left px-4 py-3">Statut</th>
                      <th className="text-right px-4 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {formatMonthFull(inv.billing_month)}
                          {inv.is_historical_import && (
                            <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                              Excel
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{formatDateFr(inv.due_date)}</td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatXof(inv.expected_amount_xof)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-emerald-700 font-medium">
                          {formatXof(inv.paid_amount_xof)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-semibold">
                          {formatXof(inv.balance_xof)}
                        </td>
                        <td className="px-4 py-3">
                          <InvoiceStatusBadge status={inv.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          {inv.balance_xof > 0 && inv.status !== "not_applicable" && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedInvoiceId(inv.id);
                                setPayModalOpen(true);
                              }}
                              className="text-xs font-semibold text-brand-800 hover:underline"
                            >
                              Encaisser
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Paiements enregistrés */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100">
                <h2 className="font-semibold text-slate-900">
                  Transactions enregistrées ({data.payments.length})
                </h2>
              </div>
              {data.payments.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">
                  Aucune transaction individuelle enregistrée pour cet abonné. (Les mois « Payé »
                  antérieurs issus d&apos;Excel sont conservés comme statuts historiques sans moyen de
                  paiement inventé.)
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="text-left px-4 py-3">Reçu</th>
                        <th className="text-left px-4 py-3">Date</th>
                        <th className="text-left px-4 py-3">Moyen</th>
                        <th className="text-left px-4 py-3">Répartition</th>
                        <th className="text-right px-4 py-3">Montant</th>
                        <th className="text-right px-4 py-3">PDF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-3 font-mono text-xs font-semibold">
                            {p.receipt_number}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {formatDateTimeFr(p.payment_date || p.created_at)}
                          </td>
                          <td className="px-4 py-3">{PAYMENT_METHOD_LABELS[p.payment_method]}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {p.allocations
                              .map((a) => `${a.billing_month}: ${formatXof(a.amount_xof)}`)
                              .join(" | ")}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-emerald-700 tabular-nums">
                            {formatXof(p.amount_xof)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <a
                              href={`/api/payments/${p.id}/receipt`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-800 hover:underline"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                              Reçu
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <QuickPaymentModal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        preselectedSubscriberId={sub?.id}
        preselectedInvoiceId={selectedInvoiceId}
        onSuccess={load}
      />
    </AppShell>
  );
}

function InfoItem({
  label,
  value,
  strong,
  icon,
}: {
  label: string;
  value: string;
  strong?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd
        className={`mt-0.5 flex items-center gap-1.5 ${
          strong ? "font-bold text-slate-900" : "text-slate-800"
        }`}
      >
        {icon}
        {value}
      </dd>
    </div>
  );
}
