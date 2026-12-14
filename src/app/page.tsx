"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import {
  Wallet,
  TrendingUp,
  AlertCircle,
  Users,
  UserCheck,
  UserX,
  Clock,
  ArrowRight,
  FileSpreadsheet,
  CheckCircle2,
  CalendarClock,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { QuickPaymentModal } from "@/components/QuickPaymentModal";
import { formatDateFr, formatMonthFull, formatXof } from "@/lib/dates";
import { PAYMENT_METHOD_LABELS } from "@/lib/reports/exports";
import { PaymentMethod } from "@/types/domain";

interface DashboardResponse {
  todayISO: string;
  selectedMonth: string;
  selectedYear: string;
  hasImportedData: boolean;
  availableMonths: string[];
  availableYears: string[];
  currentMonthPayments: {
    month: string;
    paymentMonth: string;
    paid: Array<{
      invoice: {
        id: string;
        billing_month: string;
        due_date: string;
        expected_amount_xof: number;
        paid_amount_xof: number;
        balance_xof: number;
        status: string;
      };
      subscriber: { id: string; full_name: string; subscription_type: string } | null;
    }>;
    paidTotalXof: number;
    due: Array<{
      invoice: {
        id: string;
        billing_month: string;
        due_date: string;
        expected_amount_xof: number;
        paid_amount_xof: number;
        balance_xof: number;
        status: string;
      };
      subscriber: { id: string; full_name: string; subscription_type: string } | null;
    }>;
    dueTotalXof: number;
    unpaid: Array<{
      invoice: {
        id: string;
        billing_month: string;
        due_date: string;
        expected_amount_xof: number;
        paid_amount_xof: number;
        balance_xof: number;
        status: string;
      };
      subscriber: { id: string; full_name: string; subscription_type: string } | null;
    }>;
    unpaidTotalXof: number;
  };
  finances: {
    revenueSelectedMonth: number;
    expectedSelectedMonth: number;
    remainingSelectedMonth: number;
    recoveryRateSelectedMonth: number;
    totalCollectedAllTime: number;
    totalRemainingAllTime: number;
    expensesSelectedMonth: number;
    profitSelectedMonth: number;
    totalStarlinkAllTime: number;
    totalHardwareAllTime: number;
    totalOtherExpensesAllTime: number;
    totalExpensesAllTime: number;
    operatingProfitAllTime: number;
    netProfitAllTime: number;
  };
  subscriptions: {
    total: number;
    active: number;
    suspended: number;
    cancelled: number;
    newInPeriod: number;
  };
  daily: {
    dueToday: Array<{
      invoice: { id: string; billing_month: string; due_date: string; balance_xof: number };
      subscriber: { id: string; full_name: string } | null;
    }>;
    overdueCount: number;
    overdueInvoices: Array<{
      invoice: { id: string; billing_month: string; due_date: string; balance_xof: number };
      subscriber: { id: string; full_name: string } | null;
    }>;
    upcomingDue: Array<{
      invoice: { id: string; billing_month: string; due_date: string; balance_xof: number };
      subscriber: { id: string; full_name: string } | null;
    }>;
    recentPayments: Array<{
      payment: {
        id: string;
        receipt_number: string;
        amount_xof: number;
        payment_method: PaymentMethod;
        payment_date: string | null;
        created_at: string;
      };
      subscriber: { id: string; full_name: string } | null;
    }>;
    clientsToFollowUp: Array<{
      subscriber: { id: string; full_name: string; phone: string };
      overdue_count: number;
      overdue_amount_xof: number;
      oldest_due_date: string;
    }>;
  };
  charts: {
    revenueSeries: Array<{
      month: string;
      label: string;
      attendu: number;
      encaisse: number;
      restant: number;
      frais: number;
      benefice: number;
      abonnesActifs: number;
    }>;
    planDistribution: Array<{
      name: string;
      count: number;
      monthlyRevenue: number;
    }>;
  };
}

const PIE_COLORS = ["#1f4e78", "#2563eb", "#0ea5e9", "#10b981", "#f59e0b"];

export default function DashboardPage() {
  const [month, setMonth] = useState<string>("");
  const [year, setYear] = useState<string>("all");
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobilePayTab, setMobilePayTab] = useState<"all" | "paid" | "due" | "unpaid">("all");
  const [quickPayTarget, setQuickPayTarget] = useState<{
    subId: string;
    invId: string;
  } | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (month) params.set("month", month);
    if (year) params.set("year", year);
    try {
      const res = await fetch(`/api/dashboard?${params.toString()}`);
      if (res.ok) {
        const json = (await res.json()) as DashboardResponse;
        setData(json);
        if (!month) setMonth(json.selectedMonth);
      }
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <AppShell
      title="Tableau de bord"
      subtitle="Suivi financier, abonnements et échéances — Ma Gestion WiFi"
      onDataMutated={loadDashboard}
    >
      <div className="space-y-6">
        {/* Bandeau d'importation Excel si la base est vide */}
        {data && !data.hasImportedData && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <FileSpreadsheet className="w-6 h-6 text-brand-800 shrink-0 mt-0.5" />
              <div>
                <h2 className="font-semibold text-brand-900">
                  Importation initiale Excel requise
                </h2>
                <p className="text-sm text-brand-800/90 mt-0.5">
                  Votre classeur officiel <strong>Suivi_Abonnements_WiFi_Officiel.xlsx</strong> (15
                  abonnés, Sept-25 à Déc-26) est prêt pour contrôle et rapprochement avant validation
                  définitive.
                </p>
              </div>
            </div>
            <Link
              href="/parametres?tab=import"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-800 text-white text-sm font-semibold hover:bg-brand-700"
            >
              Ouvrir l&apos;écran de contrôle Excel
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}

        {/* Filtres mensuels et annuels */}
        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs sm:text-sm text-slate-600">
            Aujourd&apos;hui (Dakar) :{" "}
            <strong className="text-slate-900">{data ? formatDateFr(data.todayISO) : "—"}</strong>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-3">
            <select
              aria-label="Filtrer par année"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
            >
              <option value="all">Toutes années</option>
              {(data?.availableYears ?? []).map((y) => (
                <option key={y} value={y}>
                  Année {y}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrer par période"
              value={month || "all"}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
            >
              <option value="all">Toute l&apos;année</option>
              {(data?.availableMonths ?? []).map((m) => (
                <option key={m} value={m}>
                  {formatMonthFull(m)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading && !data ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Chargement des indicateurs depuis la base de données...
          </div>
        ) : (
          data && (
            <>
              {/* FINANCES & RENTABILITÉ */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Finances, CA &amp; Bénéfices
                  </h2>
                  <Link href="/frais" className="text-xs text-brand-700 font-medium hover:underline">
                    Frais &amp; matériel →
                  </Link>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                  <KpiCard
                    label="CA encaissé (mois)"
                    value={formatXof(data.finances.revenueSelectedMonth)}
                    sub={`Attendu : ${formatXof(data.finances.expectedSelectedMonth)} (${data.finances.recoveryRateSelectedMonth}%)`}
                    icon={<Wallet className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />}
                    accent="emerald"
                  />
                  <KpiCard
                    label="Reste à encaisser (mois)"
                    value={formatXof(data.finances.remainingSelectedMonth)}
                    sub={`Cumul impayés : ${formatXof(data.finances.totalRemainingAllTime)}`}
                    icon={<AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-rose-600" />}
                    accent={data.finances.remainingSelectedMonth > 0 ? "rose" : "emerald"}
                  />
                  <KpiCard
                    label="Frais Starlink (mois)"
                    value={formatXof(data.finances.expensesSelectedMonth)}
                    sub="Charges imputées au mois"
                    icon={<AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600" />}
                  />
                  <KpiCard
                    label="Bénéfice net (mois)"
                    value={formatXof(data.finances.profitSelectedMonth)}
                    sub="CA encaissé − frais mois"
                    icon={<TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-brand-700" />}
                    accent={data.finances.profitSelectedMonth >= 0 ? "emerald" : "rose"}
                  />
                  <div className="col-span-2 sm:col-span-1">
                    <KpiCard
                      label="Résultat net global"
                      value={formatXof(data.finances.netProfitAllTime)}
                      sub={`Après Starlink & matériel (${formatXof(data.finances.totalHardwareAllTime)})`}
                      icon={<TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600" />}
                      accent={data.finances.netProfitAllTime >= 0 ? "emerald" : "rose"}
                    />
                  </div>
                </div>
              </section>

              {/* PAIEMENTS DU MOIS EN COURS : EFFECTUÉS / EN ÉCHÉANCE / NON EFFECTUÉS */}
              <section>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Paiements de {formatMonthFull(data.currentMonthPayments.paymentMonth)} —{" "}
                      <span className="text-brand-800">
                        Consommation {formatMonthFull(data.currentMonthPayments.month)}
                      </span>
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Règle terme échu : la consommation d&apos;un mois est payable le mois suivant.
                    </p>
                  </div>
                  <Link href="/echeances" className="text-xs text-brand-700 hover:underline">
                    Voir toutes les échéances
                  </Link>
                </div>

                {/* Filtre rapide mobile pour naviguer en 1 clic sans se perdre */}
                <div className="flex lg:hidden gap-1.5 overflow-x-auto pb-2 mb-2">
                  {[
                    { key: "all", label: "Tout" },
                    { key: "paid", label: `Effectués (${data.currentMonthPayments.paid.length})` },
                    { key: "due", label: `Échéance (${data.currentMonthPayments.due.length})` },
                    { key: "unpaid", label: `Non payés (${data.currentMonthPayments.unpaid.length})` },
                  ].map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setMobilePayTab(t.key as "all" | "paid" | "due" | "unpaid")}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 border transition ${
                        mobilePayTab === t.key
                          ? "bg-brand-800 text-white border-brand-800"
                          : "bg-white text-slate-600 border-slate-200"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {/* 1. Effectués */}
                  <div
                    className={`bg-white rounded-2xl border border-emerald-200 overflow-hidden flex-col ${
                      mobilePayTab === "all" || mobilePayTab === "paid" ? "flex" : "hidden lg:flex"
                    }`}
                  >
                    <div className="px-4 py-3 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span className="font-semibold text-sm text-emerald-900">
                          Effectués ({data.currentMonthPayments.paid.length})
                        </span>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-emerald-800">
                        {formatXof(data.currentMonthPayments.paidTotalXof)}
                      </span>
                    </div>
                    <div className="p-3 space-y-2 max-h-72 overflow-y-auto flex-1">
                      {data.currentMonthPayments.paid.length === 0 ? (
                        <p className="text-xs text-slate-500 py-4 text-center">
                          Aucun paiement effectué sur ce mois.
                        </p>
                      ) : (
                        data.currentMonthPayments.paid.map(({ invoice, subscriber }) => (
                          <div
                            key={invoice.id}
                            className="p-2.5 rounded-xl bg-emerald-50/40 border border-emerald-100 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <Link
                                href={subscriber ? `/abonnes/${subscriber.id}` : "#"}
                                className="font-semibold text-slate-900 hover:underline truncate block"
                              >
                                {subscriber?.full_name ?? "Abonné"}
                              </Link>
                              <div className="text-slate-500">
                                Échéance : {formatDateFr(invoice.due_date)}
                              </div>
                            </div>
                            <span className="font-bold tabular-nums text-emerald-700 shrink-0">
                              {formatXof(invoice.paid_amount_xof)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* 2. En échéance (aujourd'hui ou à venir ce mois-ci) */}
                  <div
                    className={`bg-white rounded-2xl border border-amber-200 overflow-hidden flex-col ${
                      mobilePayTab === "all" || mobilePayTab === "due" ? "flex" : "hidden lg:flex"
                    }`}
                  >
                    <div className="px-4 py-3 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CalendarClock className="w-4 h-4 text-amber-600" />
                        <span className="font-semibold text-sm text-amber-900">
                          En échéance ({data.currentMonthPayments.due.length})
                        </span>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-amber-900">
                        {formatXof(data.currentMonthPayments.dueTotalXof)}
                      </span>
                    </div>
                    <div className="p-3 space-y-2 max-h-72 overflow-y-auto flex-1">
                      {data.currentMonthPayments.due.length === 0 ? (
                        <p className="text-xs text-slate-500 py-4 text-center">
                          Aucune échéance en attente sur ce mois.
                        </p>
                      ) : (
                        data.currentMonthPayments.due.map(({ invoice, subscriber }) => {
                          const isToday = invoice.due_date === data.todayISO;
                          return (
                            <div
                              key={invoice.id}
                              className="p-2.5 rounded-xl bg-amber-50/40 border border-amber-100 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <Link
                                  href={subscriber ? `/abonnes/${subscriber.id}` : "#"}
                                  className="font-semibold text-slate-900 hover:underline truncate block"
                                >
                                  {subscriber?.full_name ?? "Abonné"}
                                </Link>
                                <div className="text-amber-800 flex items-center gap-1.5">
                                  <span>Le {formatDateFr(invoice.due_date)}</span>
                                  {isToday && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-200 text-amber-950 font-semibold text-[10px]">
                                      Aujourd&apos;hui
                                    </span>
                                  )}
                                  {invoice.paid_amount_xof > 0 && (
                                    <span className="text-[10px] text-blue-700 font-medium">
                                      Partiel
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-bold tabular-nums text-amber-900">
                                  {formatXof(invoice.balance_xof)}
                                </span>
                                {subscriber && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setQuickPayTarget({
                                        subId: subscriber.id,
                                        invId: invoice.id,
                                      })
                                    }
                                    className="px-2 py-1 rounded-md bg-brand-800 text-white text-[11px] font-semibold hover:bg-brand-700"
                                  >
                                    Encaisser
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* 3. Non effectués (échéance passée) */}
                  <div
                    className={`bg-white rounded-2xl border border-rose-200 overflow-hidden flex-col ${
                      mobilePayTab === "all" || mobilePayTab === "unpaid" ? "flex" : "hidden lg:flex"
                    }`}
                  >
                    <div className="px-4 py-3 bg-rose-50 border-b border-rose-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <XCircle className="w-4 h-4 text-rose-600" />
                        <span className="font-semibold text-sm text-rose-900">
                          Non effectués ({data.currentMonthPayments.unpaid.length})
                        </span>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-rose-800">
                        {formatXof(data.currentMonthPayments.unpaidTotalXof)}
                      </span>
                    </div>
                    <div className="p-3 space-y-2 max-h-72 overflow-y-auto flex-1">
                      {data.currentMonthPayments.unpaid.length === 0 ? (
                        <p className="text-xs text-emerald-700 py-4 text-center">
                          Aucun paiement en retard sur ce mois !
                        </p>
                      ) : (
                        data.currentMonthPayments.unpaid.map(({ invoice, subscriber }) => (
                          <div
                            key={invoice.id}
                            className="p-2.5 rounded-xl bg-rose-50/40 border border-rose-100 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <Link
                                href={subscriber ? `/abonnes/${subscriber.id}` : "#"}
                                className="font-semibold text-slate-900 hover:underline truncate block"
                              >
                                {subscriber?.full_name ?? "Abonné"}
                              </Link>
                              <div className="text-rose-700">
                                Échu le {formatDateFr(invoice.due_date)}
                                {invoice.paid_amount_xof > 0 && (
                                  <span className="ml-1.5 text-blue-700 font-medium">
                                    (reçu {formatXof(invoice.paid_amount_xof)})
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-bold tabular-nums text-rose-700">
                                {formatXof(invoice.balance_xof)}
                              </span>
                              {subscriber && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setQuickPayTarget({
                                      subId: subscriber.id,
                                      invId: invoice.id,
                                    })
                                  }
                                  className="px-2 py-1 rounded-md bg-rose-700 text-white text-[11px] font-semibold hover:bg-rose-800"
                                >
                                  Encaisser
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* ABONNEMENTS */}
              <section>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  Abonnements
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                  <MiniStat label="Total clients" value={data.subscriptions.total} icon={<Users className="w-4 h-4 text-slate-500" />} />
                  <MiniStat label="Actifs" value={data.subscriptions.active} tone="text-emerald-700" icon={<UserCheck className="w-4 h-4 text-emerald-600" />} />
                  <MiniStat label="Suspendus" value={data.subscriptions.suspended} tone="text-amber-700" icon={<Clock className="w-4 h-4 text-amber-600" />} />
                  <MiniStat label="Résiliés" value={data.subscriptions.cancelled} tone="text-rose-700" icon={<UserX className="w-4 h-4 text-rose-600" />} />
                  <MiniStat label="Nouveaux (période)" value={data.subscriptions.newInPeriod} tone="text-brand-700" icon={<Users className="w-4 h-4 text-brand-600" />} />
                </div>
              </section>

              {/* SUIVI QUOTIDIEN */}
              <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold text-sm text-slate-900">
                      À payer aujourd&apos;hui & Prochaines (7j)
                    </h3>
                    <Link href="/echeances" className="text-xs text-brand-700 hover:underline">
                      Voir tout
                    </Link>
                  </div>
                  {data.daily.dueToday.length === 0 && data.daily.upcomingDue.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4">
                      Aucune échéance imminente dans les 7 prochains jours.
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-60 overflow-y-auto">
                      {data.daily.dueToday.map((item) => (
                        <div
                          key={item.invoice.id}
                          className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between text-xs"
                        >
                          <div>
                            <div className="font-semibold text-slate-900">
                              {item.subscriber?.full_name}
                            </div>
                            <div className="text-amber-800">Échéance aujourd&apos;hui</div>
                          </div>
                          <div className="font-bold tabular-nums text-amber-900">
                            {formatXof(item.invoice.balance_xof)}
                          </div>
                        </div>
                      ))}
                      {data.daily.upcomingDue.map((item) => (
                        <div
                          key={item.invoice.id}
                          className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                        >
                          <div>
                            <div className="font-medium text-slate-900">
                              {item.subscriber?.full_name}
                            </div>
                            <div className="text-slate-500">
                              Échéance le {formatDateFr(item.invoice.due_date)}
                            </div>
                          </div>
                          <div className="font-semibold tabular-nums text-slate-800">
                            {formatXof(item.invoice.balance_xof)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold text-sm text-slate-900">
                      Clients à relancer ({data.daily.clientsToFollowUp.length})
                    </h3>
                    <Link href="/impayes" className="text-xs text-rose-600 hover:underline">
                      Gérer les impayés
                    </Link>
                  </div>
                  {data.daily.clientsToFollowUp.length === 0 ? (
                    <p className="text-xs text-emerald-700 py-4">
                      Aucun retard de paiement à relancer.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {data.daily.clientsToFollowUp.slice(0, 8).map((c) => (
                        <Link
                          key={c.subscriber.id}
                          href={`/abonnes/${c.subscriber.id}`}
                          className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-100 hover:border-rose-300 flex items-center justify-between text-xs transition"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {c.subscriber.full_name}
                            </div>
                            <div className="text-rose-700">
                              {c.overdue_count} mois échu(s) • depuis {formatDateFr(c.oldest_due_date)}
                            </div>
                          </div>
                          <div className="font-bold tabular-nums text-rose-700 shrink-0 ml-2">
                            {formatXof(c.overdue_amount_xof)}
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold text-sm text-slate-900">Derniers paiements</h3>
                    <Link href="/paiements" className="text-xs text-brand-700 hover:underline">
                      Historique
                    </Link>
                  </div>
                  {data.daily.recentPayments.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4">
                      Aucun paiement manuel enregistré depuis la mise en service.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {data.daily.recentPayments.map(({ payment, subscriber }) => (
                        <div
                          key={payment.id}
                          className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {subscriber?.full_name}
                            </div>
                            <div className="text-slate-500">
                              {payment.receipt_number} •{" "}
                              {PAYMENT_METHOD_LABELS[payment.payment_method]}
                            </div>
                          </div>
                          <div className="font-bold tabular-nums text-emerald-700 shrink-0 ml-2">
                            {formatXof(payment.amount_xof)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* GRAPHIQUES */}
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <h3 className="font-semibold text-sm text-slate-900 mb-4">
                    Recettes attendues vs encaissées (FCFA)
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.charts.revenueSeries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val: number) => formatXof(val)} />
                        <Legend />
                        <Bar dataKey="attendu" name="Attendu" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="encaisse" name="Encaissé" fill="#1f4e78" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <h3 className="font-semibold text-sm text-slate-900 mb-4">
                    CA encaissé, Frais Starlink &amp; Bénéfice par mois (FCFA)
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.charts.revenueSeries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val: number) => formatXof(val)} />
                        <Legend />
                        <Area
                          type="monotone"
                          dataKey="encaisse"
                          name="CA encaissé"
                          stroke="#1f4e78"
                          fill="#dbeafe"
                          strokeWidth={2}
                        />
                        <Area
                          type="monotone"
                          dataKey="frais"
                          name="Frais mensuels"
                          stroke="#d97706"
                          fill="#fef3c7"
                          strokeWidth={2}
                        />
                        <Area
                          type="monotone"
                          dataKey="benefice"
                          name="Bénéfice mensuel"
                          stroke="#059669"
                          fill="#d1fae5"
                          strokeWidth={2.5}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <h3 className="font-semibold text-sm text-slate-900 mb-4">
                    Répartition des abonnés par offre
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.charts.planDistribution}
                          dataKey="count"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={82}
                          label
                        >
                          {data.charts.planDistribution.map((entry, index) => (
                            <Cell
                              key={entry.name}
                              fill={PIE_COLORS[index % PIE_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <h3 className="font-semibold text-sm text-slate-900 mb-4">
                    Évolution du nombre d&apos;abonnés facturés
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={data.charts.revenueSeries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey="abonnesActifs"
                          name="Abonnés facturés"
                          stroke="#2563eb"
                          strokeWidth={2.5}
                          dot={{ r: 3 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>
            </>
          )
        )}
      </div>

      <QuickPaymentModal
        open={Boolean(quickPayTarget)}
        onClose={() => setQuickPayTarget(null)}
        preselectedSubscriberId={quickPayTarget?.subId}
        preselectedInvoiceId={quickPayTarget?.invId}
        onSuccess={loadDashboard}
      />
    </AppShell>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon,
  accent,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  accent?: "emerald" | "rose";
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 flex flex-col justify-between h-full">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] sm:text-xs font-medium text-slate-500 leading-snug">
          {label}
        </span>
        {icon}
      </div>
      <div
        className={`text-base sm:text-xl font-bold mt-2 tabular-nums ${
          accent === "emerald"
            ? "text-emerald-700"
            : accent === "rose"
              ? "text-rose-700"
              : "text-slate-900"
        }`}
      >
        {value}
      </div>
      <div className="text-[11px] text-slate-400 mt-1 leading-snug">{sub}</div>
    </div>
  );
}

function MiniStat({
  label,
  value,
  tone = "text-slate-900",
  icon,
}: {
  label: string;
  value: number;
  tone?: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500">{label}</span>
        {icon}
      </div>
      <div className={`text-2xl font-bold mt-1.5 tabular-nums ${tone}`}>{value}</div>
    </div>
  );
}
