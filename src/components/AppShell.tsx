"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Users,
  CreditCard,
  CalendarClock,
  AlertTriangle,
  History,
  FileBarChart2,
  Settings,
  Plus,
  Wifi,
  WifiOff,
  RefreshCw,
  LogOut,
  Menu,
  X,
  UserPlus,
  Receipt,
} from "lucide-react";
import { QuickPaymentModal } from "./QuickPaymentModal";
import { getOfflineQueue, syncOfflinePayments } from "@/lib/offline/queue";

const NAV_ITEMS = [
  { href: "/", label: "Tableau de bord", shortLabel: "Accueil", icon: LayoutDashboard },
  { href: "/abonnes", label: "Abonnés", shortLabel: "Abonnés", icon: Users },
  { href: "/paiements", label: "Paiements", shortLabel: "Paiements", icon: CreditCard },
  { href: "/echeances", label: "Échéances", shortLabel: "Échéances", icon: CalendarClock },
  { href: "/impayes", label: "Impayés", shortLabel: "Impayés", icon: AlertTriangle },
  { href: "/frais", label: "Frais & Bénéfices", shortLabel: "Frais", icon: Receipt },
  { href: "/historique", label: "Historique", shortLabel: "Historique", icon: History },
  { href: "/rapports", label: "Rapports", shortLabel: "Rapports", icon: FileBarChart2 },
  { href: "/parametres", label: "Paramètres", shortLabel: "Réglages", icon: Settings },
];

const MOBILE_BOTTOM_TABS = [
  { href: "/", label: "Accueil", icon: LayoutDashboard },
  { href: "/abonnes", label: "Abonnés", icon: Users },
  { href: "/impayes", label: "Impayés", icon: AlertTriangle },
  { href: "/frais", label: "Frais", icon: Receipt },
];

export function AppShell({
  title,
  subtitle,
  children,
  onDataMutated,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  onDataMutated?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const updateStatus = () => {
      setIsOnline(navigator.onLine);
      setPendingOfflineCount(getOfflineQueue().length);
    };

    updateStatus();
    window.addEventListener("online", updateStatus);
    window.addEventListener("offline", updateStatus);
    window.addEventListener("btwifi-offline-queue-changed", updateStatus);

    return () => {
      window.removeEventListener("online", updateStatus);
      window.removeEventListener("offline", updateStatus);
      window.removeEventListener("btwifi-offline-queue-changed", updateStatus);
    };
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    setSyncNotice(null);
    const res = await syncOfflinePayments();
    setPendingOfflineCount(getOfflineQueue().length);
    setSyncing(false);
    if (res.synced > 0 || res.duplicates > 0) {
      setSyncNotice(
        `Synchronisation terminée : ${res.synced} confirmé(s), ${res.duplicates} déjà présent(s), ${res.failed} en attente.`
      );
      onDataMutated?.();
    } else if (res.failed > 0) {
      setSyncNotice(`Synchronisation impossible pour ${res.failed} opération(s).`);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const isRouteActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-brand-900 text-white shrink-0 sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
              <Wifi className="w-5 h-5 text-blue-300" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm leading-tight truncate">Ma Gestion WiFi</div>
              <div className="text-[11px] text-blue-200/80">Starlink • FCFA</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Se déconnecter"
            aria-label="Se déconnecter"
            className="p-2 rounded-lg text-blue-200 hover:bg-white/10 hover:text-white transition shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? "bg-white text-brand-900 shadow-sm"
                    : "text-blue-100/85 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10">
          <div
            className={`px-3 py-2 rounded-lg text-xs flex items-center justify-between ${
              isOnline ? "bg-emerald-500/15 text-emerald-200" : "bg-amber-500/20 text-amber-200"
            }`}
          >
            <span className="flex items-center gap-2">
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isOnline ? "Connecté" : "Hors ligne (PWA)"}
            </span>
            {pendingOfflineCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-900 font-bold text-[10px]">
                {pendingOfflineCount}
              </span>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer (toutes les sections + déconnexion directement en haut) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-brand-900 text-white flex flex-col z-10 h-full shadow-2xl">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Wifi className="w-5 h-5 text-blue-300" />
                <div className="font-bold text-sm">Ma Gestion WiFi</div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10"
                aria-label="Fermer le menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Action rapide Déconnexion visible immédiatement en haut */}
            <div className="px-3 pt-3 pb-2 border-b border-white/10 flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs ${
                  isOnline ? "bg-emerald-500/15 text-emerald-200" : "bg-amber-500/20 text-amber-200"
                }`}
              >
                {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                {isOnline ? "En ligne" : "Hors ligne"}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-white text-xs font-medium hover:bg-rose-600 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                Déconnexion
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                      active ? "bg-white text-brand-900" : "text-blue-100 hover:bg-white/10"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-3.5 sm:px-6 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-bold text-slate-900 truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="hidden sm:block text-xs text-slate-500 truncate">{subtitle}</p>
              )}
            </div>

            {/* Boutons prioritaires + Déconnexion immédiatement accessible */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {pendingOfflineCount > 0 && (
                <button
                  type="button"
                  onClick={handleSync}
                  disabled={!isOnline || syncing}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold hover:bg-amber-200 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
                  <span className="hidden sm:inline">Synchroniser</span> ({pendingOfflineCount})
                </button>
              )}

              <Link
                href="/abonnes?new=1"
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
              >
                <UserPlus className="w-3.5 h-3.5 text-brand-700" />
                Nouvel abonné
              </Link>

              <button
                type="button"
                onClick={() => setPaymentModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-brand-800 text-white text-xs sm:text-sm font-semibold hover:bg-brand-700 shadow-sm transition"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="sm:hidden">Paiement</span>
                <span className="hidden sm:inline">Enregistrer un paiement</span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                title="Déconnexion"
                aria-label="Déconnexion"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 text-xs font-medium transition"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span className="hidden md:inline">Déconnexion</span>
              </button>
            </div>
          </div>

          {!isOnline && (
            <div className="mt-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                Mode hors connexion actif. Vos nouveaux paiements sont mis en file d&apos;attente.
              </span>
            </div>
          )}

          {syncNotice && (
            <div className="mt-2 rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-900">
              {syncNotice}
            </div>
          )}
        </header>

        <main className="flex-1 p-3.5 sm:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Barre de navigation inférieure fixe sur mobile — accès direct sans se perdre */}
      <nav
        aria-label="Navigation mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 px-1 py-1.5 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]"
      >
        <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
          {MOBILE_BOTTOM_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = isRouteActive(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-medium transition ${
                  active ? "text-brand-800 bg-brand-50" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className={`w-5 h-5 mb-0.5 ${active ? "stroke-[2.3]" : ""}`} />
                <span className="truncate">{tab.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-medium text-slate-500 hover:text-slate-800"
          >
            <Menu className="w-5 h-5 mb-0.5" />
            <span>Menu</span>
          </button>
        </div>
      </nav>

      <QuickPaymentModal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        onSuccess={() => onDataMutated?.()}
      />
    </div>
  );
}
