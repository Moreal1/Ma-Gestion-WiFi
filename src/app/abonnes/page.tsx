"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Search, UserPlus, Wifi, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SubscriberStatusBadge } from "@/components/StatusBadge";
import { Subscriber, SubscriptionPlan, SubscriptionType } from "@/types/domain";
import { formatDateFr, formatXof, getDakarTodayISO } from "@/lib/dates";

type SubscriberWithStats = Subscriber & {
  stats: {
    totalExpected: number;
    totalPaid: number;
    totalBalance: number;
    overdueCount: number;
  };
};

export default function AbonnesPage() {
  const [subscribers, setSubscribers] = useState<SubscriberWithStats[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  // Formulaire nouvel abonné
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [subscriptionType, setSubscriptionType] = useState<SubscriptionType>("Maison");
  const [monthlyRate, setMonthlyRate] = useState(10000);
  const [startDate, setStartDate] = useState(getDakarTodayISO());
  const [billingDay, setBillingDay] = useState(1);
  const [address, setAddress] = useState("");
  const [wanIp, setWanIp] = useState("");
  const [routerEquipment, setRouterEquipment] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (typeFilter !== "all") params.set("type", typeFilter);
    try {
      const res = await fetch(`/api/subscribers?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setSubscribers(data.subscribers || []);
        setPlans(data.plans || []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, typeFilter]);

  useEffect(() => {
    load();
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("new") === "1") {
      setShowModal(true);
    }
  }, [load]);

  const handlePlanChange = (type: SubscriptionType) => {
    setSubscriptionType(type);
    const match = plans.find((p) =>
      type === "Maison" ? p.category === "maison" : p.category === "routeur_partage"
    );
    if (match) setMonthlyRate(match.monthly_price_xof);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          phone,
          subscription_type: subscriptionType,
          monthly_rate_xof: Number(monthlyRate),
          start_date: startDate,
          billing_day: Number(billingDay),
          address,
          wan_ip: wanIp,
          router_equipment: routerEquipment,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Erreur lors de la création.");
        return;
      }
      setShowModal(false);
      setFullName("");
      setPhone("");
      setAddress("");
      setWanIp("");
      setRouterEquipment("");
      setNotes("");
      load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Abonnés"
      subtitle={`${subscribers.length} abonné(s) affiché(s) — Référentiel clients Ma Gestion WiFi`}
      onDataMutated={load}
    >
      <div className="space-y-4">
        {/* Barre de recherche & filtres */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center gap-3 justify-between">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher nom, téléphone, IP WAN, routeur..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-brand-700 focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="all">Tous statuts (hors archivés)</option>
              <option value="active">Actifs</option>
              <option value="suspended">Suspendus</option>
              <option value="cancelled">Résiliés</option>
              <option value="archived">Archivés</option>
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="all">Toutes offres</option>
              <option value="Maison">Maison</option>
              <option value="Routeur partagé">Routeur partagé</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-800 text-white text-sm font-semibold hover:bg-brand-700"
          >
            <UserPlus className="w-4 h-4" />
            Nouvel abonné
          </button>
        </div>

        {/* Tableau responsive */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-3">N°</th>
                  <th className="text-left px-4 py-3">Abonné</th>
                  <th className="text-left px-4 py-3">Offre</th>
                  <th className="text-right px-4 py-3">Tarif</th>
                  <th className="text-left px-4 py-3">Début / Jour</th>
                  <th className="text-left px-4 py-3">IP WAN / Routeur</th>
                  <th className="text-right px-4 py-3">Solde restant</th>
                  <th className="text-left px-4 py-3">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      Chargement des abonnés...
                    </td>
                  </tr>
                ) : subscribers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      Aucun abonné trouvé.
                    </td>
                  </tr>
                ) : (
                  subscribers.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50 transition">
                      <td className="px-4 py-3 text-slate-500 font-medium tabular-nums">
                        #{s.subscriber_number}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/abonnes/${s.id}`}
                          className="font-semibold text-brand-800 hover:underline"
                        >
                          {s.full_name}
                        </Link>
                        {s.phone && (
                          <div className="text-xs text-slate-500">{s.phone}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{s.subscription_type}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatXof(s.monthly_rate_xof)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{formatDateFr(s.start_date)}</div>
                        <div className="text-slate-400">Jour {s.billing_day} du mois</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <div className="inline-flex items-center gap-1.5 font-mono">
                          <Wifi className="w-3.5 h-3.5 text-slate-400" />
                          {s.wan_ip || "—"}
                        </div>
                        {s.router_equipment && s.router_equipment !== s.wan_ip && (
                          <div className="text-slate-400">{s.router_equipment}</div>
                        )}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-bold tabular-nums ${
                          s.stats.totalBalance > 0 ? "text-rose-700" : "text-emerald-700"
                        }`}
                      >
                        {formatXof(s.stats.totalBalance)}
                      </td>
                      <td className="px-4 py-3">
                        <SubscriberStatusBadge status={s.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal Nouvel Abonné */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl border border-slate-200 overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 bg-brand-800 text-white">
              <h2 className="text-base font-semibold">Ajouter un nouvel abonné</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {formError && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-sm text-rose-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nom complet *
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex: Maison 12 - Diallo_Family"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Téléphone
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="77 000 00 00"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Type d&apos;abonnement *
                  </label>
                  <select
                    value={subscriptionType}
                    onChange={(e) => handlePlanChange(e.target.value as SubscriptionType)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="Maison">Maison</option>
                    <option value="Routeur partagé">Routeur partagé</option>
                    <option value="Autre">Autre</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tarif mensuel (FCFA) *
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    required
                    min={0}
                    step={1}
                    value={monthlyRate}
                    onChange={(e) => setMonthlyRate(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Date de début *
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      const day = Number(e.target.value.slice(8, 10));
                      if (day >= 1 && day <= 31) setBillingDay(day);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jour habituel de paiement (1-31) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={31}
                    value={billingDay}
                    onChange={(e) => setBillingDay(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Adresse IP WAN
                  </label>
                  <input
                    value={wanIp}
                    onChange={(e) => setWanIp(e.target.value)}
                    placeholder="192.168.1.13 ou Routeur maison"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Équipement / Routeur associé
                  </label>
                  <input
                    value={routerEquipment}
                    onChange={(e) => setRouterEquipment(e.target.value)}
                    placeholder="Routeur TP-Link / Diop Family..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Adresse / Localisation
                </label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Quartier, repère..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-brand-800 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-50"
                >
                  {saving ? "Enregistrement..." : "Créer l'abonné"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
