import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "./db/supabase";

export const SESSION_COOKIE_NAME = "mgwifi_admin_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 jours

export interface AdminSession {
  id: string;
  email: string;
  full_name: string;
  mode: "supabase" | "local";
}

function getSecret(): string {
  return (
    process.env.APP_SESSION_SECRET ||
    "ma-gestion-wifi-dev-secret-change-in-prod"
  );
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function createSessionToken(session: AdminSession): string {
  const payload = {
    ...session,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): AdminSession | null {
  if (!token || !token.includes(".")) return null;
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) return null;
  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf-8")) as AdminSession & {
      exp: number;
    };
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return {
      id: parsed.id,
      email: parsed.email,
      full_name: parsed.full_name,
      mode: parsed.mode,
    };
  } catch {
    return null;
  }
}

export async function authenticateAdminCredentials(
  email: string,
  password: string
): Promise<AdminSession | null> {
  const normalizedEmail = email.trim().toLowerCase();

  // Mode Supabase Auth si configuré
  if (isSupabaseConfigured()) {
    const sb = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
    const { data, error } = await sb.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });
    if (error || !data.user) return null;
    return {
      id: data.user.id,
      email: data.user.email || normalizedEmail,
      full_name:
        (data.user.user_metadata?.full_name as string) ||
        process.env.ADMIN_NAME ||
        "Administrateur Ma Gestion WiFi",
      mode: "supabase",
    };
  }

  // Mode local sécurisé (compte administrateur unique)
  const expectedEmail = (
    process.env.ADMIN_EMAIL || "admin@magestionwifi.sn"
  )
    .trim()
    .toLowerCase();
  const expectedPassword = process.env.ADMIN_PASSWORD || "ChangeMe2026!";

  const emailMatch = normalizedEmail === expectedEmail;
  const passBuf = Buffer.from(password);
  const expPassBuf = Buffer.from(expectedPassword);
  const passMatch =
    passBuf.length === expPassBuf.length &&
    crypto.timingSafeEqual(passBuf, expPassBuf);

  if (!emailMatch || !passMatch) return null;

  return {
    id: "admin-singleton-1",
    email: expectedEmail,
    full_name: process.env.ADMIN_NAME || "Administrateur Ma Gestion WiFi",
    mode: "local",
  };
}

export async function getCurrentAdmin(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function requireAdminApi(): Promise<
  { admin: AdminSession; errorResponse: null } | { admin: null; errorResponse: NextResponse }
> {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return {
      admin: null,
      errorResponse: NextResponse.json(
        { error: "Authentification administrateur requise." },
        { status: 401 }
      ),
    };
  }
  return { admin, errorResponse: null };
}

export function setSessionCookie(response: NextResponse, session: AdminSession): void {
  const token = createSessionToken(session);
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
