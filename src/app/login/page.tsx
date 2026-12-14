"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Wifi, Lock, AlertCircle } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@magestionwifi.sn");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Identifiants incorrects.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Impossible de joindre le serveur.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-brand-900 via-brand-800 to-slate-900 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-8 pt-8 pb-6 text-center border-b border-slate-100">
          <div className="w-14 h-14 rounded-2xl bg-brand-800 text-white flex items-center justify-center mx-auto mb-4 shadow-md">
            <Wifi className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Ma Gestion WiFi</h1>
          <p className="text-sm text-slate-500 mt-1">
            Espace administrateur unique — Gestion Starlink
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-5">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Adresse email administrateur
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-700 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Mot de passe
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              placeholder="••••••••••••"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-700 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-brand-800 text-white py-3 text-sm font-semibold hover:bg-brand-700 transition disabled:opacity-50"
          >
            <Lock className="w-4 h-4" />
            {loading ? "Connexion en cours..." : "Se connecter"}
          </button>

          <p className="text-[11px] text-center text-slate-400">
            Accès privé réservé à l&apos;administrateur • Devise FCFA (XOF) • Africa/Dakar
          </p>
        </form>
      </div>
    </div>
  );
}
