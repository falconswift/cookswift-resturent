import { cookies, headers } from "next/headers";
import { decodeNeonAccessToken, encodeNeonAccessToken } from "@/lib/neon/auth";
import { parseLocalAuthFromCookies } from "@/lib/local-sqlite/local-auth";
import { isNeonSupabaseBridge } from "@/lib/config";

function parseSessionAccessToken(raw: string): string | null {
  if (!raw) return null;
  let text = raw;
  if (text.startsWith("base64-")) {
    try {
      text = Buffer.from(text.slice(7), "base64").toString("utf8");
    } catch {
      return null;
    }
  }
  try {
    text = decodeURIComponent(text);
  } catch {
    /* keep */
  }
  try {
    const parsed = JSON.parse(text) as {
      access_token?: string;
      currentSession?: { access_token?: string };
    };
    if (parsed.access_token) return parsed.access_token;
    if (parsed.currentSession?.access_token) return parsed.currentSession.access_token;
    if (Array.isArray(parsed)) {
      const first = parsed[0] as { access_token?: string } | undefined;
      if (first?.access_token) return first.access_token;
    }
  } catch {
    if (raw.startsWith("neon.")) return raw;
  }
  return null;
}

/** Bearer header or Supabase `sb-*-auth-token` cookies (Neon bridge session). */
export async function resolveServerAccessToken(): Promise<string | null> {
  const h = await headers();
  const bearer = h.get("authorization") || h.get("Authorization");
  if (bearer?.toLowerCase().startsWith("bearer ")) {
    const token = bearer.slice(7).trim();
    if (token) return token;
  }

  const cookieStore = await cookies();
  const authCookies = cookieStore
    .getAll()
    .filter((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"))
    .sort((a, b) => a.name.localeCompare(b.name));

  if (authCookies.length === 0) return null;

  if (authCookies.some((c) => /\.\d+$/.test(c.name))) {
    const combined = authCookies.map((c) => c.value).join("");
    const token = parseSessionAccessToken(combined);
    if (token) return token;
  }

  for (const c of authCookies) {
    const token = parseSessionAccessToken(c.value);
    if (token) return token;
  }

  if (isNeonSupabaseBridge()) {
    const cookieStore = await cookies();
    const local = parseLocalAuthFromCookies(cookieStore.getAll());
    if (local) return encodeNeonAccessToken(local);
  }

  return null;
}

export function userIdFromAccessToken(token: string): { id: string; email: string } | null {
  const neon = decodeNeonAccessToken(token);
  if (neon) return neon;
  return null;
}