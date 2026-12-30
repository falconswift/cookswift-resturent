import { NextRequest, NextResponse } from "next/server";
import {
  encodeNeonAccessToken,
  neonAuthSignInWithProfile,
} from "@/lib/neon/auth";
import { getNeonConnectionString } from "@/lib/neon/db";
import { supabaseAuthCookieStorageKey } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  if (!getNeonConnectionString()) {
    return NextResponse.json(
      {
        error:
          "Server DATABASE_URL missing on Vercel. Add Neon URL in Project → Environment Variables.",
      },
      { status: 500 }
    );
  }

  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "").trim();
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password required" }, { status: 400 });
  }

  try {
    const signedIn = await neonAuthSignInWithProfile(email, password);
    if (!signedIn) {
      return NextResponse.json(
        {
          error:
            "Invalid login credentials. Use admin@flame9.pizza / admin123 or Cafe demo emails after seed.",
        },
        { status: 401 }
      );
    }

    const { user, profile } = signedIn;
    const access_token = encodeNeonAccessToken(user);
    const expires_at = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7;

    const res = NextResponse.json({
      user: { id: user.id, email: user.email },
      profile,
      access_token,
      refresh_token: "neon-bridge-refresh",
      expires_at,
      expires_in: 60 * 60 * 24 * 7,
      token_type: "bearer",
    });
    const maxAge = 60 * 60 * 24 * 7;
    const cookieBase = { path: "/", maxAge, sameSite: "lax" as const };
    res.cookies.set(
      "cafe_local_auth",
      encodeURIComponent(JSON.stringify({ id: user.id, email: user.email })),
      cookieBase
    );
    res.cookies.set("theaccounts_has_shop", "true", cookieBase);
    if (profile.role) {
      res.cookies.set("theaccounts_user_role", profile.role, cookieBase);
    }
    const session = JSON.stringify({
      access_token,
      refresh_token: "neon-bridge-refresh",
      expires_at,
      expires_in: 60 * 60 * 24 * 7,
      token_type: "bearer",
      user: {
        id: user.id,
        email: user.email,
        aud: "authenticated",
        role: "authenticated",
      },
    });
    const cookieNames = new Set<string>();
    const envKey = supabaseAuthCookieStorageKey();
    if (envKey) cookieNames.add(envKey);
    const host = request.headers.get("host")?.split(":")[0] ?? "";
    if (host) {
      const label = host.split(".")[0];
      if (label) cookieNames.add(`sb-${label}-auth-token`);
      cookieNames.add(`sb-${host.replace(/\./g, "-")}-auth-token`);
    }
    for (const name of cookieNames) {
      res.cookies.set(name, session, { ...cookieBase, httpOnly: false });
    }
    return res;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Database error";
    console.error("[neon-sign-in]", message);
    const timeout =
      message.includes("timeout") || message.includes("Connection terminated");
    return NextResponse.json(
      {
        error: timeout
          ? "Neon database timeout. Wait 10s and retry, or check Vercel DATABASE_URL / DIRECT_DATABASE_URL (Neon pooler + direct)."
          : `Sign-in failed: ${message}`,
      },
      { status: 500 }
    );
  }
}