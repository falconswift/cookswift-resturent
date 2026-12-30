import { neon } from "@neondatabase/serverless";

/** Normalize Neon URL for drivers (drop channel_binding). */
export function normalizeNeonDatabaseUrl(raw: string): string {
  let url = raw.trim();
  url = url.replace(/[?&]channel_binding=[^&]*/gi, "");
  url = url.replace(/\?&/, "?").replace(/\?$/, "");
  return url;
}

export function getNeonConnectionString(): string | null {
  return (
    process.env.DATABASE_URL ||
    process.env.DIRECT_DATABASE_URL ||
    process.env.SUPABASE_DB_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    null
  );
}

export function hasNeonDatabase(): boolean {
  const url = getNeonConnectionString() || "";
  return url.includes("postgresql://") && url.includes("neon.tech");
}

function toDirectHostUrl(url: string): string {
  return normalizeNeonDatabaseUrl(url.replace("-pooler.", "."));
}

/** Serverless: pooled Neon host first (HTTP driver). */
export function neonConnectionCandidates(): string[] {
  const direct = process.env.DIRECT_DATABASE_URL?.trim();
  const pooled = process.env.DATABASE_URL?.trim();
  const supa = process.env.SUPABASE_DB_URL?.trim();

  const ordered: string[] = [];
  const push = (u?: string) => {
    if (!u) return;
    const n = normalizeNeonDatabaseUrl(u);
    if (!ordered.includes(n)) ordered.push(n);
    const directVariant = toDirectHostUrl(n);
    if (directVariant !== n && !ordered.includes(directVariant)) {
      ordered.push(directVariant);
    }
  };

  push(pooled);
  push(supa);
  push(direct);

  return ordered;
}

type NeonRows = Record<string, unknown>[];

/**
 * One-shot queries over HTTPS (no TCP pool) — reliable on Vercel serverless.
 */
export async function neonQuery(
  text: string,
  params: unknown[] = []
): Promise<NeonRows> {
  const candidates = neonConnectionCandidates();
  if (candidates.length === 0) {
    throw new Error("DATABASE_URL is not configured on server.");
  }

  const bad = candidates.find(
    (u) => u.includes("31.97.215.18") || u.includes("your-tenant-id")
  );
  if (bad) {
    throw new Error(
      "Vercel DATABASE_URL points to old VPS (31.97.215.18), not Neon. In Vercel → Settings → Environment Variables, set DATABASE_URL / DIRECT_DATABASE_URL to your neon.tech URLs from .env.local, then redeploy."
    );
  }

  let lastError: unknown;

  for (const connectionString of candidates) {
    try {
      const sql = neon(connectionString, { fullResults: true });
      const result = await sql.query(text, params);
      if (Array.isArray(result)) {
        return result as NeonRows;
      }
      const boxed = result as { rows?: NeonRows };
      return boxed.rows ?? [];
    } catch (err) {
      lastError = err;
      console.warn("[neon-db] attempt failed:", connectionString.slice(0, 40), "…");
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Neon connection failed for all configured URLs.");
}