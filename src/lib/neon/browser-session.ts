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