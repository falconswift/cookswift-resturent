import { createClient } from "@/lib/supabase/client";
import {
  encodeNeonAccessTokenBrowser,
  readBrowserCafeLocalAuth,
} from "@/lib/neon/browser-session";

function readAccessTokenFromBrowserStorage(): string | null {
  if (typeof window === "undefined") return null;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.includes("auth-token")) continue;
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { access_token?: string };
      if (parsed.access_token) return parsed.access_token;
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** Attach Supabase / Neon bridge bearer token for Route Handlers (session often in localStorage). */
export async function withApiAuthHeaders(
  init?: RequestInit
): Promise<RequestInit> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  const cafe = readBrowserCafeLocalAuth();
  const token =
    data.session?.access_token ??
    readAccessTokenFromBrowserStorage() ??
    (cafe ? encodeNeonAccessTokenBrowser(cafe) : null);
  const headers = new Headers(init?.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return {
    ...init,
    headers,
    credentials: init?.credentials ?? "include",
  };
}

export async function apiFetch(input: RequestInfo | URL, init?: RequestInit) {
  return fetch(input, await withApiAuthHeaders(init));
}