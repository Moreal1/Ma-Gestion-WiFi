"use client";

import { InvoiceStatus, SubscriberStatus } from "@/types/domain";

export function SubscriberStatusBadge({ status }: { status: SubscriberStatus }) {
  const styles: Record<SubscriberStatus, { label: string; cls: string }> = {
    active: { label: "Actif", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    suspended: { label: "Suspendu", cls: "bg-amber-50 text-amber-800 border-amber-200" },
    cancelled: { label: "Résilié", cls: "bg-rose-50 text-rose-700 border-rose-200" },
    archived: { label: "Archivé", cls: "bg-slate-100 text-slate-600 border-slate-200" },
  };
  const cfg = styles[status] ?? styles.active;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  const styles: Record<InvoiceStatus, { label: string; cls: string }> = {
    paid: { label: "Payé", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    unpaid: { label: "Non payé", cls: "bg-slate-100 text-slate-700 border-slate-200" },
    partial: { label: "Partiellement payé", cls: "bg-blue-50 text-blue-700 border-blue-200" },
    overdue: { label: "En retard", cls: "bg-rose-50 text-rose-700 border-rose-200" },
    not_applicable: { label: "Non applicable", cls: "bg-slate-50 text-slate-400 border-slate-200" },
  };
  const cfg = styles[status] ?? styles.unpaid;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}
