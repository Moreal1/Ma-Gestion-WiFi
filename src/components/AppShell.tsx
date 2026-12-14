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
  { href: "/", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/abonnes", label: "Abonnés", icon: Users },
  { href: "/paiements", label: "Paiements", icon: CreditCard },
  { href: "/echeances", label: "Échéances", icon: CalendarClock },
  { href: "/impayes", label: "Impayés", icon: AlertTriangle },
  { href: "/frais", label: "Frais & Bénéfices", icon: Receipt },
  { href: "/historique", label: "Historique", icon: History },
  { href: "/rapports", label: "Rapports", icon: FileBarChart2 },
  { href: "/parametres", label: "Paramètres", icon: Settings },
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
    window.addEventListener("mgwifi-offline-queue-changed", updateStatus);

    return () => {
      window.removeEventListener("online", updateStatus);
      window.removeEventListener("offline", updateStatus);
      window.removeEventListener("mgwifi-offline-queue-changed", updateStatus);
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

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-brand-900 text-white shrink-0">
        <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center">
            <Wifi className="w-5 h-5 text-blue-300" />
          </div>
          <div>
            <div className="font-bold text-sm leading-tight">Ma Gestion WiFi</div>
            <div className="text-[11px] text-blue-200/80">Gestion Starlink • FCFA</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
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

        <div className="p-3 border-t border-white/10 space-y-2">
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
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-blue-200 hover:bg-white/10 transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Déconnexion</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-brand-900 text-white flex flex-col z-10">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="font-bold text-sm">Ma Gestion WiFi</div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                      active ? "bg-white text-brand-900" : "text-blue-100 hover:bg-white/10"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/10">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-blue-200 hover:bg-white/10"
              >
                <LogOut className="w-4 h-4" />
                <span>Déconnexion</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
                aria-label="Menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-xs text-slate-500 truncate">{subtitle}</p>
                )}
              </div>
            </div>

            {/* Boutons prioritaires */}
            <div className="flex flex-wrap items-center gap-2">
              {pendingOfflineCount > 0 && (
                <button
                  type="button"
                  onClick={handleSync}
                  disabled={!isOnline || syncing}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold hover:bg-amber-200 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
                  Synchroniser ({pendingOfflineCount})
                </button>
              )}

              <Link
                href="/impayes"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                Impayés
              </Link>

              <Link
                href="/abonnes?new=1"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
              >
                <UserPlus className="w-3.5 h-3.5 text-brand-700" />
                Nouvel abonné
              </Link>

              <button
                type="button"
                onClick={() => setPaymentModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-800 text-white text-xs sm:text-sm font-semibold hover:bg-brand-700 shadow-sm transition"
              >
                <Plus className="w-4 h-4" />
                Enregistrer un paiement
              </button>
            </div>
          </div>

          {!isOnline && (
            <div className="mt-2.5 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                Mode hors connexion actif (Starlink indisponible). Consultation des dernières données
                synchronisées et mise en file d&apos;attente des nouveaux paiements.
              </span>
            </div>
          )}

          {syncNotice && (
            <div className="mt-2.5 rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-900">
              {syncNotice}
            </div>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      <QuickPaymentModal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        onSuccess={() => onDataMutated?.()}
      />
    </div>
  );
}
