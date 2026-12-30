import { encodeNeonAccessToken } from "@/lib/neon/auth";

type NeonFilter = { column: string; op: string; value: unknown };

const POSTGREST_OPS = new Set(["eq", "neq", "gt", "gte", "lt", "lte", "ilike", "in", "is"]);

export function parsePostgrestSearchParams(
  searchParams: URLSearchParams
): {
  filters: NeonFilter[];
  order?: { column: string; ascending: boolean };
  limit?: number;
  offset?: number;
  single: boolean;
  maybeSingle: boolean;
  countOnly: boolean;
} {
  const filters: NeonFilter[] = [];
  let order: { column: string; ascending: boolean } | undefined;
  let limit: number | undefined;
  let offset: number | undefined;
  const prefer = searchParams.get("Prefer") || "";

  for (const [key, raw] of searchParams.entries()) {
    if (key === "select" || key === "or" || key === "and") continue;
    if (key === "order") {
      const part = raw.split(".")[0];
      if (part && /^[a-zA-Z0-9_]+$/.test(part)) {
        order = { column: part, ascending: !raw.toLowerCase().includes(".desc") };
      }
      continue;
    }
    if (key === "limit") {
      const n = Number(raw);
      if (n > 0) limit = n;
      continue;
    }
    if (key === "offset") {
      const n = Number(raw);
      if (n >= 0) offset = n;
      continue;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(key)) continue;

    const dot = raw.indexOf(".");
    if (dot < 1) continue;
    const op = raw.slice(0, dot);
    let value: unknown = raw.slice(dot + 1);
    if (!POSTGREST_OPS.has(op)) continue;

    if (op === "in") {
      value = String(value)
        .replace(/^\(/, "")
        .replace(/\)$/, "")
        .split(",")
        .map((s) => s.trim());
    } else if (op === "is" && value === "null") {
      value = null;
    }

    filters.push({ column: key, op: op === "is" ? "is" : op, value });
  }

  const single = prefer.includes("single=true") || limit === 1;
  const maybeSingle = prefer.includes("maybeSingle=true");
  const countOnly = prefer.includes("count=exact");

  return { filters, order, limit, offset, single, maybeSingle, countOnly };
}

export async function callNeonQuery(
  requestUrl: string,
  body: Record<string, unknown>
): Promise<{ data: unknown; error: { message?: string } | null; count?: number }> {
  const res = await fetch(new URL("/api/neon-query", requestUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  return (await res.json()) as {
    data: unknown;
    error: { message?: string } | null;
    count?: number;
  };
}

export function gotrueTokenResponse(user: { id: string; email: string }) {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: encodeNeonAccessToken(user),
    token_type: "bearer",
    expires_in: 60 * 60 * 24 * 7,
    expires_at: now + 60 * 60 * 24 * 7,
    refresh_token: "neon-bridge-refresh",
    user: {
      id: user.id,
      aud: "authenticated",
      role: "authenticated",
      email: user.email,
      email_confirmed_at: new Date().toISOString(),
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  };
}