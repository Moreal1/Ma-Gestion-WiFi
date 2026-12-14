"use client";

import { OfflineQueuedPayment } from "@/types/domain";

const QUEUE_KEY = "mgwifi_offline_payment_queue_v1";
const SNAPSHOT_KEY = "mgwifi_offline_snapshot_v1";

export interface OfflineCachedSnapshot {
  updated_at: string;
  subscribers: Array<{
    id: string;
    full_name: string;
    subscription_type: string;
    monthly_rate_xof: number;
    status: string;
  }>;
  unpaid_invoices: Array<{
    id: string;
    subscriber_id: string;
    billing_month: string;
    due_date: string;
    expected_amount_xof: number;
    paid_amount_xof: number;
    balance_xof: number;
    status: string;
  }>;
}

export function getOfflineQueue(): OfflineQueuedPayment[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(items: OfflineQueuedPayment[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent("mgwifi-offline-queue-changed"));
}

export function enqueueOfflinePayment(item: OfflineQueuedPayment): OfflineQueuedPayment[] {
  const current = getOfflineQueue();
  if (current.some((q) => q.idempotency_key === item.idempotency_key)) {
    return current;
  }
  const updated = [item, ...current];
  saveOfflineQueue(updated);
  return updated;
}

export function removeOfflinePayment(idempotencyKey: string): OfflineQueuedPayment[] {
  const updated = getOfflineQueue().filter(
    (q) => q.idempotency_key !== idempotencyKey
  );
  saveOfflineQueue(updated);
  return updated;
}

export function saveOfflineSnapshot(snapshot: OfflineCachedSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors
  }
}

export function getOfflineSnapshot(): OfflineCachedSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as OfflineCachedSnapshot;
  } catch {
    return null;
  }
}

/**
 * Synchronise la file d'attente hors connexion avec la base centrale.
 * Ne retire un paiement de la file qu'après confirmation explicite du serveur (200/201).
 * L'idempotency_key garantit l'absence totale de doublons.
 */
export async function syncOfflinePayments(): Promise<{
  synced: number;
  duplicates: number;
  failed: number;
}> {
  const queue = getOfflineQueue();
  if (queue.length === 0) return { synced: 0, duplicates: 0, failed: 0 };

  let synced = 0;
  let duplicates = 0;
  let failed = 0;
  const remaining: OfflineQueuedPayment[] = [];

  for (const item of queue) {
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotency_key: item.idempotency_key,
          subscriber_id: item.subscriber_id,
          amount_xof: item.amount_xof,
          payment_method: item.payment_method,
          reference: item.reference,
          notes: item.notes,
          synced_from_offline: true,
          offline_created_at: item.offline_created_at,
          allocations: item.allocations.map((a) => ({
            invoice_id: a.invoice_id,
            amount_xof: a.amount_xof,
          })),
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as { duplicate?: boolean };
        if (data.duplicate) {
          duplicates += 1;
        } else {
          synced += 1;
        }
      } else {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        failed += 1;
        remaining.push({
          ...item,
          sync_status: "error",
          last_error: errData.error || `Erreur serveur (${res.status})`,
        });
      }
    } catch {
      failed += 1;
      remaining.push({
        ...item,
        sync_status: "pending",
        last_error: "Connexion toujours indisponible",
      });
    }
  }

  saveOfflineQueue(remaining);
  return { synced, duplicates, failed };
}
