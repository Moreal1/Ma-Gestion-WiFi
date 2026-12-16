"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Trash2,
  TrendingUp,
  Wallet,
  Wrench,
  Wifi,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Expense, ExpenseCategory, ExtraRevenue } from "@/types/domain";
import {
  formatDateFr,
  formatMonthFull,
  formatXof,
  getDakarCurrentMonth,
  getDakarTodayISO,
} from "@/lib/dates";

interface ProfitabilityResponse {
  summary: {
    totalCaExpectedXof: number;
    totalCaCollectedXof: number;
    totalEntryFeesXof: number;
    totalGlobalRevenueXof: number;
    totalStarlinkXof: number;
    totalHardwareXof: number;
    totalOtherExpensesXof: number;
    totalExpensesAllXof: number;
    operatingProfitXof: number;
    netProfitAfterHardwareXof: number;
    hardwareRecoveryRate: number;
  };
  monthlySeries: Array<{
    month: string;
    label: string;
    caExpectedXof: number;
    caCollectedXof: number;
    starlinkXof: number;
    otherMonthlyExpensesXof: number;
    totalMonthlyExpensesXof: number;
    monthlyProfitXof: number;
    marginRate: number;
  }>;
  expenses: Expense[];
  extraRevenues: ExtraRevenue[];
}

const CATEGORY_LABELS: Record<ExpenseCategory, { label: string; cls: string }> = {
  starlink: { label: "Starlink", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  materiel: { label: "Matériel", cls: "bg-purple-50 text-purple-700 border-purple-200" },
  maintenance: { label: "Maintenance", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  autre: { label: "Autre", cls: "bg-slate-100 text-slate-700 border-slate-200" },
};

export default function FraisBeneficesPage() {
  const [data, setData] = useState<ProfitabilityResponse | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [showModal, setShowModal] = useState(false);
  const [showRevModal, setShowRevModal] = useState(false);
  const [revLabel, setRevLabel] = useState("Frais d'entrée abonnement — nouvelle maison");
  const [revDate, setRevDate] = useState(getDakarTodayISO());
  const [revQty, setRevQty] = useState(1);
  const [revPrice, setRevPrice] = useState(25000);
  const [revNotes, setRevNotes] = useState("");
  const [savingRev, setSavingRev] = useState(false);

  // Formulaire nouveau frais
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("starlink");
  const [billingMonth, setBillingMonth] = useState<string>(getDakarCurrentMonth());
  const [attachMonth, setAttachMonth] = useState<boolean>(true);
  const [expenseDate, setExpenseDate] = useState<string>(getDakarTodayISO());
  const [quantity, setQuantity] = useState<number>(1);
  const [unitPrice, setUnitPrice] = useState<number>(30000);
  const [notes, setNotes] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/expenses");
    if (res.ok) {
      setData(await res.json());
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCategoryPreset = (cat: ExpenseCategory) => {
    setCategory(cat);
    if (cat === "starlink") {
      setAttachMonth(true);
      setUnitPrice(30000);
      setQuantity(1);
      if (!label) setLabel(`Abonnement Starlink — ${formatMonthFull(billingMonth)}`);
    } else if (cat === "materiel") {
      setAttachMonth(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label,
          category,
          billing_month: attachMonth ? billingMonth : null,
          expense_date: expenseDate,
          quantity: Number(quantity),
          unit_price_xof: Number(unitPrice),
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Erreur lors de l'enregistrement du frais.");
        return;
      }
      setShowModal(false);
      setLabel("");
      setNotes("");
      setQuantity(1);
      load();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, itemLabel: string) => {
    if (!window.confirm(`Supprimer le frais « ${itemLabel} » ?`)) return;
    const res = await fetch(`/api/expenses?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) load();
  };

  const handleCreateRevenue = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRev(true);
    try {
      const res = await fetch("/api/revenues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: revLabel,
          category: "installation",
          revenue_date: revDate,
          quantity: Number(revQty),
          unit_price_xof: Number(revPrice),
          notes: revNotes,
        }),
      });
      if (res.ok) {
        setShowRevModal(false);
        setRevNotes("");
        setRevQty(1);
        load();
      }
    } finally {
      setSavingRev(false);
    }
  };

  const handleDeleteRevenue = async (id: string, itemLabel: string) => {
    if (!window.confirm(`Supprimer « ${itemLabel} » ?`)) return;
    const res = await fetch(`/api/revenues?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) load();
  };

  const filteredExpenses = (data?.expenses ?? []).filter((e) =>
    categoryFilter === "all" ? true : e.category === categoryFilter
  );

  return (
    <AppShell
      title="Frais, Matériel & Bénéfices"
      subtitle="Chiffre d'affaires mensuel, abonnements Starlink, investissements réseau et résultat net"
      onDataMutated={load}
    >
      <div className="space-y-6">
        {data && (
          <>
            {/* Synthèse Rentabilité globale */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
              <SummaryCard
                label="CA global encaissé"
                value={formatXof(data.summary.totalGlobalRevenueXof)}
                sub={`Abonnements ${formatXof(data.summary.totalCaCollectedXof)} + Entrées ${formatXof(data.summary.totalEntryFeesXof)}`}
                icon={<Wallet className="w-5 h-5 text-brand-700" />}
              />
              <SummaryCard
                label="Frais d'entrée / installation"
                value={formatXof(data.summary.totalEntryFeesXof)}
                sub="Versés à l'abonnement initial"
                icon={<TrendingUp className="w-5 h-5 text-emerald-600" />}
                tone="text-emerald-700"
              />
              <SummaryCard
                label="Frais Starlink cumulés"
                value={formatXof(data.summary.totalStarlinkXof)}
                sub="60 000 Janv + 30 000/mois dès Févr"
                icon={<Wifi className="w-5 h-5 text-blue-600" />}
              />
              <SummaryCard
                label="Investissement matériel"
                value={formatXof(data.summary.totalHardwareXof)}
                sub={`Amorti à ${data.summary.hardwareRecoveryRate}% par l'exploitation`}
                icon={<Wrench className="w-5 h-5 text-purple-600" />}
              />
              <div className="col-span-2 sm:col-span-1">
                <SummaryCard
                  label="Résultat net global"
                  value={formatXof(data.summary.netProfitAfterHardwareXof)}
                  sub="CA global − Starlink − tout le matériel"
                  icon={<TrendingUp className="w-5 h-5 text-emerald-700" />}
                  tone={
                    data.summary.netProfitAfterHardwareXof >= 0
                      ? "text-emerald-700"
                      : "text-rose-700"
                  }
                />
              </div>
            </div>

            {/* Frais d'entrée / installation encaissés */}
            <div className="bg-white rounded-2xl border border-emerald-200 overflow-hidden">
              <div className="px-5 py-4 bg-emerald-50/70 border-b border-emerald-100 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-emerald-950 text-sm sm:text-base">
                    Frais d&apos;entrée / installation encaissés ({formatXof(data.summary.totalEntryFeesXof)})
                  </h2>
                  <p className="text-xs text-emerald-800">
                    Sommes versées par les maisons lors de leur entrée / raccordement initial
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRevModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-800"
                >
                  <Plus className="w-4 h-4" />
                  Ajouter un frais d&apos;entrée
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {data.extraRevenues.map((rev) => (
                  <div
                    key={rev.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <div className="font-medium text-slate-900">{rev.label}</div>
                      <div className="text-xs text-slate-500">
                        {rev.quantity} × {formatXof(rev.unit_price_xof)}
                        {rev.notes ? ` • ${rev.notes}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-bold tabular-nums text-emerald-700">
                        +{formatXof(rev.total_amount_xof)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteRevenue(rev.id, rev.label)}
                        className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        title="Supprimer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Tableau CA & Bénéfices mois par mois */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900">
                    Chiffre d&apos;affaires (CA) et Bénéfice par mois
                  </h2>
                  <p className="text-xs text-slate-500">
                    Comparaison mensuelle entre CA encaissé, frais Starlink et bénéfice net mensuel
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-800 text-white text-sm font-semibold hover:bg-brand-700"
                >
                  <Plus className="w-4 h-4" />
                  Ajouter un frais
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="text-left px-4 py-3">Mois</th>
                      <th className="text-right px-4 py-3">CA attendu</th>
                      <th className="text-right px-4 py-3">CA encaissé</th>
                      <th className="text-right px-4 py-3">Starlink</th>
                      <th className="text-right px-4 py-3">Autres frais</th>
                      <th className="text-right px-4 py-3">Bénéfice mensuel</th>
                      <th className="text-right px-4 py-3">Marge</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.monthlySeries.map((row) => (
                      <tr key={row.month} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {formatMonthFull(row.month)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                          {formatXof(row.caExpectedXof)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-semibold text-brand-800">
                          {formatXof(row.caCollectedXof)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-amber-800">
                          {row.starlinkXof > 0 ? formatXof(row.starlinkXof) : "—"}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                          {row.otherMonthlyExpensesXof > 0
                            ? formatXof(row.otherMonthlyExpensesXof)
                            : "—"}
                        </td>
                        <td
                          className={`px-4 py-3 text-right tabular-nums font-bold ${
                            row.monthlyProfitXof >= 0 ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {formatXof(row.monthlyProfitXof)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-xs text-slate-600">
                          {row.caCollectedXof > 0 ? `${row.marginRate}%` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Détail des frais & investissements matériel */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold text-slate-900">
                  Liste des frais &amp; équipements ({filteredExpenses.length})
                </h2>
                <div className="flex flex-wrap gap-2">
                  {(["all", "materiel", "starlink", "maintenance", "autre"] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                        categoryFilter === cat
                          ? "bg-brand-800 text-white border-brand-800"
                          : "bg-white text-slate-700 border-slate-200"
                      }`}
                    >
                      {cat === "all" ? "Tous" : CATEGORY_LABELS[cat].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="text-left px-4 py-3">Libellé</th>
                      <th className="text-left px-4 py-3">Catégorie</th>
                      <th className="text-left px-4 py-3">Date / Mois</th>
                      <th className="text-center px-4 py-3">Qté</th>
                      <th className="text-right px-4 py-3">Prix unitaire</th>
                      <th className="text-right px-4 py-3">Total</th>
                      <th className="text-right px-4 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredExpenses.map((exp) => {
                      const badge = CATEGORY_LABELS[exp.category] ?? CATEGORY_LABELS.autre;
                      return (
                        <tr key={exp.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">{exp.label}</div>
                            {exp.notes && (
                              <div className="text-xs text-slate-500">{exp.notes}</div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            <div>{formatDateFr(exp.expense_date)}</div>
                            {exp.billing_month && (
                              <div className="text-brand-700 font-medium">
                                Mois : {formatMonthFull(exp.billing_month)}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center tabular-nums">{exp.quantity}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                            {formatXof(exp.unit_price_xof)}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums font-bold text-slate-900">
                            {formatXof(exp.total_amount_xof)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDelete(exp.id, exp.label)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              title="Supprimer ce frais"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Modal Ajouter un frais */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 bg-brand-800 text-white">
              <h2 className="text-base font-semibold">Ajouter un frais / équipement</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {error && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-sm text-rose-700">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Catégorie *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => handleCategoryPreset(e.target.value as ExpenseCategory)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="starlink">Abonnement Starlink</option>
                    <option value="materiel">Matériel / Équipement</option>
                    <option value="maintenance">Maintenance / Réparation</option>
                    <option value="autre">Autre frais</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Date du frais *
                  </label>
                  <input
                    type="date"
                    required
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Libellé *
                </label>
                <input
                  required
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Ex: Abonnement Starlink Janvier 2027, Câble RJ45..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Quantité *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Prix unitaire (FCFA) *
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    required
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between text-sm">
                <span className="text-slate-600">Montant total calculé :</span>
                <strong className="text-brand-800 text-base tabular-nums">
                  {formatXof((Number(quantity) || 0) * (Number(unitPrice) || 0))}
                </strong>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={attachMonth}
                    onChange={(e) => setAttachMonth(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Imputer ce frais sur le bénéfice d&apos;un mois précis (sinon compté en investissement global)
                </label>
                {attachMonth && (
                  <input
                    type="month"
                    value={billingMonth}
                    onChange={(e) => setBillingMonth(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Détails éventuels..."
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
                  {saving ? "Enregistrement..." : "Enregistrer le frais"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Ajouter un frais d'entrée */}
      {showRevModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-emerald-700 text-white">
              <h2 className="text-base font-semibold">Ajouter un frais d&apos;entrée / installation</h2>
              <button
                type="button"
                onClick={() => setShowRevModal(false)}
                className="p-1 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateRevenue} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Libellé *</label>
                <input
                  required
                  value={revLabel}
                  onChange={(e) => setRevLabel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nombre *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={revQty}
                    onChange={(e) => setRevQty(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Montant / unité (FCFA) *
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    required
                    value={revPrice}
                    onChange={(e) => setRevPrice(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
                <input
                  type="date"
                  required
                  value={revDate}
                  onChange={(e) => setRevDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  value={revNotes}
                  onChange={(e) => setRevNotes(e.target.value)}
                  placeholder="Nom de la maison..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex items-center justify-between text-sm">
                <span className="text-emerald-800">Total encaissé :</span>
                <strong className="text-emerald-900 text-base tabular-nums">
                  +{formatXof((Number(revQty) || 0) * (Number(revPrice) || 0))}
                </strong>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRevModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingRev}
                  className="px-5 py-2 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50"
                >
                  {savingRev ? "Enregistrement..." : "Enregistrer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function SummaryCard({
  label,
  value,
  sub,
  icon,
  tone = "text-slate-900",
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  tone?: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        {icon}
      </div>
      <div className={`text-xl font-bold mt-2 tabular-nums ${tone}`}>{value}</div>
      <div className="text-xs text-slate-400 mt-1">{sub}</div>
    </div>
  );
}
