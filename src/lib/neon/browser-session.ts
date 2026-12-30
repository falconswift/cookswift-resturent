export type NeonAuthUser = { id: string; email: string };

/** Browser-safe neon bearer (matches server `encodeNeonAccessToken`). */
export function encodeNeonAccessTokenBrowser(user: NeonAuthUser): string {
  const json = JSON.stringify({
    sub: user.id,
    email: user.email,
    role: "authenticated",
  });
  const b64 = btoa(unescape(encodeURIComponent(json)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
  return `neon.${b64}`;
}

export function readBrowserCafeLocalAuth(): NeonAuthUser | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith("cafe_local_auth="));
  if (!match) return null;
  try {
    const raw = decodeURIComponent(match.slice("cafe_local_auth=".length));
    const parsed = JSON.parse(raw) as NeonAuthUser;
    if (parsed?.id && parsed?.email) return parsed;
  } catch {
    /* ignore */
  }
  return null;
}

/** Persist Supabase-js session in localStorage (Neon bridge tokens are not JWTs). */
export function persistNeonBridgeAuthSession(input: {
  user: { id: string; email: string };
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
}): void {
  if (typeof window === "undefined") return;

  const expires_at =
    input.expires_at ?? Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7;
  const session = {
    access_token: input.access_token,
    refresh_token: input.refresh_token ?? "neon-bridge-refresh",
    expires_in: Math.max(60, expires_at - Math.floor(Date.now() / 1000)),
    expires_at,
    token_type: "bearer",
    user: {
      id: input.user.id,
      aud: "authenticated",
      role: "authenticated",
      email: input.user.email,
      email_confirmed_at: new Date().toISOString(),
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  };

  const hostLabel = window.location.hostname.split(".")[0] || "localhost";
  const keys = [
    `sb-${hostLabel}-auth-token`,
    `sb-${window.location.hostname.replace(/\./g, "-")}-auth-token`,
  ];

  const raw = JSON.stringify(session);
  for (const key of keys) {
    try {
      localStorage.setItem(key, raw);
    } catch {
      /* ignore quota */
    }
  }
}

/** Cloud / Vercel / hosted — always Neon API login (not legacy Supabase host). */
export function shouldUseNeonSignInClient(): boolean {
  if (process.env.NEXT_PUBLIC_USE_LOCAL_SQLITE === "true") return false;
  if (process.env.NEXT_PUBLIC_USE_MOCK === "true") return false;
  if (typeof window !== "undefined") {
    const host = window.location.hostname.toLowerCase();
    if (
      host.endsWith(".vercel.app") ||
      host.includes("falconswift.online") ||
      host.includes("cookswift")
    ) {
      return true;
    }
  }
  return true;
}