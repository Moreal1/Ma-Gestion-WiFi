import fs from "fs";
import path from "path";
import crypto from "crypto";
import { get as blobGet, put as blobPut } from "@vercel/blob";
import { DatabaseState, SubscriptionPlan } from "@/types/domain";
import { getSupabaseAdminClient, isSupabaseAdminConfigured } from "./supabase";
import {
  ensureExpensesSeeded,
  ensureExtraRevenuesSeeded,
  populateInitialSeedData,
} from "./seed";

const DEFAULT_DB_DIR =
  process.env.VERCEL === "1"
    ? "/tmp/ma-gestion-wifi-data"
    : path.join(process.cwd(), ".data");
const DEFAULT_DB_FILE = path.join(DEFAULT_DB_DIR, "ma-gestion-wifi.json");
const BLOB_DB_PATHNAME = "ma-gestion-wifi/database.json";

export function getDbFilePath(): string {
  return process.env.MGWIFI_DB_PATH || DEFAULT_DB_FILE;
}

function isBlobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN && !process.env.MGWIFI_DB_PATH);
}

export function createInitialDatabaseState(): DatabaseState {
  const now = new Date().toISOString();
  const defaultPlans: SubscriptionPlan[] = [
    {
      id: "plan-maison-10000",
      code: "MAISON_10000",
      name: "Abonnement Maison",
      category: "maison",
      monthly_price_xof: 10000,
      description: "Connexion WiFi Starlink pour foyer / maison (IP WAN dédiée)",
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: "plan-routeur-2000",
      code: "ROUTEUR_2000",
      name: "Routeur partagé (Standard)",
      category: "routeur_partage",
      monthly_price_xof: 2000,
      description: "Accès WiFi via routeur partagé — tarif standard",
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: "plan-routeur-2500",
      code: "ROUTEUR_2500",
      name: "Routeur partagé (Étendu)",
      category: "routeur_partage",
      monthly_price_xof: 2500,
      description: "Accès WiFi via routeur partagé — tarif étendu",
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ];

  const base: DatabaseState = {
    admin_users: [
      {
        id: "admin-singleton-1",
        email: process.env.ADMIN_EMAIL || "admin@magestionwifi.sn",
        full_name: process.env.ADMIN_NAME || "Administrateur Ma Gestion WiFi",
        created_at: now,
      },
    ],
    subscription_plans: defaultPlans,
    subscribers: [],
    subscriptions: [],
    monthly_invoices: [],
    payments: [],
    payment_allocations: [],
    suspension_history: [],
    audit_logs: [],
    excel_import_batches: [],
    expenses: [],
    expenses_seeded: false,
    extra_revenues: [],
    extra_revenues_seeded: false,
  };

  // Pré-remplissage automatique (sauf si explicitement désactivé par les tests unitaires)
  if (process.env.MGWIFI_SKIP_AUTO_SEED !== "1") {
    return populateInitialSeedData(base);
  }
  ensureExpensesSeeded(base);
  ensureExtraRevenuesSeeded(base);
  return base;
}

function ensureLocalDbExists(): string {
  const filePath = getDbFilePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(filePath)) {
    const initial = createInitialDatabaseState();
    fs.writeFileSync(filePath, JSON.stringify(initial, null, 2), "utf-8");
  }
  return filePath;
}

async function readBlobDatabase(): Promise<DatabaseState> {
  try {
    const result = await blobGet(BLOB_DB_PATHNAME, {
      access: "private",
      useCache: false,
    });
    if (result && result.statusCode === 200 && result.stream) {
      const text = await new Response(result.stream).text();
      if (text.trim()) {
        const parsed = JSON.parse(text) as DatabaseState;
        const c1 = ensureExpensesSeeded(parsed);
        const c2 = ensureExtraRevenuesSeeded(parsed);
        if (c1 || c2) {
          await writeBlobDatabase(parsed);
        }
        return parsed;
      }
    }
  } catch {
    // Premier démarrage : le fichier n'existe pas encore dans le store privé
  }

  const seeded = createInitialDatabaseState();
  await writeBlobDatabase(seeded);
  return seeded;
}

async function writeBlobDatabase(state: DatabaseState): Promise<void> {
  await blobPut(BLOB_DB_PATHNAME, JSON.stringify(state), {
    access: "private",
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: "application/json",
  });
}

export async function readDatabase(): Promise<DatabaseState> {
  // 1. Supabase PostgreSQL si configuré
  if (isSupabaseAdminConfigured() && !process.env.MGWIFI_DB_PATH) {
    const sb = getSupabaseAdminClient()!;
    const [
      admin_users,
      subscription_plans,
      subscribers,
      subscriptions,
      monthly_invoices,
      payments,
      payment_allocations,
      suspension_history,
      audit_logs,
      excel_import_batches,
    ] = await Promise.all([
      sb.from("admin_users").select("*"),
      sb.from("subscription_plans").select("*").order("monthly_price_xof", { ascending: false }),
      sb.from("subscribers").select("*").order("subscriber_number", { ascending: true }),
      sb.from("subscriptions").select("*").order("effective_from", { ascending: false }),
      sb.from("monthly_invoices").select("*").order("billing_month", { ascending: true }),
      sb.from("payments").select("*").order("created_at", { ascending: false }),
      sb.from("payment_allocations").select("*"),
      sb.from("suspension_history").select("*").order("effective_date", { ascending: false }),
      sb.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(500),
      sb.from("excel_import_batches").select("*").order("created_at", { ascending: false }),
    ]);

    return {
      admin_users: (admin_users.data ?? []) as DatabaseState["admin_users"],
      subscription_plans: (subscription_plans.data ?? []) as DatabaseState["subscription_plans"],
      subscribers: (subscribers.data ?? []) as DatabaseState["subscribers"],
      subscriptions: (subscriptions.data ?? []) as DatabaseState["subscriptions"],
      monthly_invoices: (monthly_invoices.data ?? []) as DatabaseState["monthly_invoices"],
      payments: (payments.data ?? []) as DatabaseState["payments"],
      payment_allocations: (payment_allocations.data ?? []) as DatabaseState["payment_allocations"],
      suspension_history: (suspension_history.data ?? []) as DatabaseState["suspension_history"],
      audit_logs: (audit_logs.data ?? []) as DatabaseState["audit_logs"],
      excel_import_batches: (excel_import_batches.data ?? []) as DatabaseState["excel_import_batches"],
    };
  }

  // 2. Base cloud privée intégrée à Vercel (Vercel Blob Private Store)
  if (isBlobConfigured()) {
    return readBlobDatabase();
  }

  // 3. Stockage local persistant (développement & tests)
  const filePath = ensureLocalDbExists();
  const raw = fs.readFileSync(filePath, "utf-8");
  const parsed = JSON.parse(raw) as DatabaseState;
  const c1 = ensureExpensesSeeded(parsed);
  const c2 = ensureExtraRevenuesSeeded(parsed);
  if (c1 || c2) {
    fs.writeFileSync(filePath, JSON.stringify(parsed, null, 2), "utf-8");
  }
  return parsed;
}

export async function writeDatabase(state: DatabaseState): Promise<void> {
  // 1. Supabase PostgreSQL si configuré
  if (isSupabaseAdminConfigured() && !process.env.MGWIFI_DB_PATH) {
    const sb = getSupabaseAdminClient()!;
    if (state.subscription_plans.length > 0) {
      await sb.from("subscription_plans").upsert(state.subscription_plans, { onConflict: "id" });
    }
    if (state.subscribers.length > 0) {
      await sb.from("subscribers").upsert(state.subscribers, { onConflict: "id" });
    }
    if (state.subscriptions.length > 0) {
      await sb.from("subscriptions").upsert(state.subscriptions, { onConflict: "id" });
    }
    if (state.monthly_invoices.length > 0) {
      const invoicesForSb = state.monthly_invoices.map(({ balance_xof: _b, ...rest }) => rest);
      await sb.from("monthly_invoices").upsert(invoicesForSb, { onConflict: "id" });
    }
    if (state.payments.length > 0) {
      await sb.from("payments").upsert(state.payments, { onConflict: "id" });
    }
    if (state.payment_allocations.length > 0) {
      await sb.from("payment_allocations").upsert(state.payment_allocations, { onConflict: "id" });
    }
    if (state.suspension_history.length > 0) {
      await sb.from("suspension_history").upsert(state.suspension_history, { onConflict: "id" });
    }
    if (state.audit_logs.length > 0) {
      await sb.from("audit_logs").upsert(state.audit_logs, { onConflict: "id" });
    }
    if (state.excel_import_batches.length > 0) {
      await sb.from("excel_import_batches").upsert(state.excel_import_batches, { onConflict: "id" });
    }
    return;
  }

  // 2. Base cloud privée intégrée à Vercel
  if (isBlobConfigured()) {
    await writeBlobDatabase(state);
    return;
  }

  // 3. Stockage local persistant
  const filePath = ensureLocalDbExists();
  const tmpFile = `${filePath}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), "utf-8");
  fs.renameSync(tmpFile, filePath);
}

export function generateId(): string {
  return crypto.randomUUID();
}
