import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticateAdminCredentials, setSessionCookie } from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().email("Adresse email invalide."),
  password: z.string().min(1, "Mot de passe requis."),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Identifiants invalides." },
        { status: 400 }
      );
    }

    const session = await authenticateAdminCredentials(
      parsed.data.email,
      parsed.data.password
    );
    if (!session) {
      return NextResponse.json(
        { error: "Email ou mot de passe incorrect." },
        { status: 401 }
      );
    }

    const response = NextResponse.json({ admin: session });
    setSessionCookie(response, session);
    return response;
  } catch {
    return NextResponse.json(
      { error: "Erreur lors de la connexion." },
      { status: 500 }
    );
  }
}
