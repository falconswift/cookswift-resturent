/**
 * Runtime configuration from environment variables.
 * Cafe Master defaults to local SQLite when cloud Supabase is not configured.
 *
 * For backend switch rules and AI onboarding, see docs/DATABASE_BACKEND.md
 * and import helpers from @/lib/database (not scattered env checks).
 */

export function getSupabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!url) {
    if (isLocalSqliteEnabled()) return "";
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL.");
  }
  return url;
}

export function getSupabaseAnonKey(): string {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!key) {
    if (isLocalSqliteEnabled()) return "";
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }
  return key;
}

/** Platform (super-admin) shop used for SaaS plans, gateways, announcements. */
export function getPlatformShopId(): string {
  return process.env.NEXT_PUBLIC_PLATFORM_SHOP_ID || "";
}

/** Flame 9 restaurant / menu shop — never the SaaS platform shop id. */
export function getFlame9MenuShopId(): string {
  return (
    process.env.NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID?.trim() ||
    process.env.PUBLIC_MENU_SHOP_ID?.trim() ||
    ""
  );
}

/** Single-tenant business shop id (browser + server). */
export function getConfiguredTenantShopId(): string {
  const brand = (process.env.NEXT_PUBLIC_BRAND || "").toLowerCase();
  if (brand === "flame9" || brand === "cafecookswift" || brand === "cafe-cook") {
    return getFlame9MenuShopId();
  }
  return (
    getFlame9MenuShopId() ||
    process.env.NEXT_PUBLIC_PLATFORM_SHOP_ID?.trim() ||
    ""
  );
}

export function getServiceRoleKey(): string | undefined {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || undefined;
}

export function getDatabaseUrl(): string | undefined {
  return process.env.SUPABASE_DB_URL || process.env.DATABASE_URL || undefined;
}

export function getGoogleOAuthClientId(): string {
  return process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
}

export function isMockSupabaseEnabled(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCK === "true";
}

/** Vercel / serverless — never use on-disk SQLite (read-only filesystem). */
export function isCloudDeployment(): boolean {
  if (process.env.VERCEL === "1" || process.env.VERCEL === "true") return true;
  if (process.env.NEXT_PUBLIC_VERCEL_URL?.trim()) return true;
  if (typeof window !== "undefined") {
    const host = window.location.hostname.toLowerCase();
    if (host.endsWith(".vercel.app")) return true;
  }
  return false;
}

function hasCloudPostgresUrl(): boolean {
  const db = (process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || "").trim();
  return (
    db.includes("postgresql://") &&
    (db.includes("neon.tech") ||
      db.includes("@db:") ||
      db.includes("pooler.") ||
      db.includes("amazonaws.com"))
  );
}

function isRestaurantProductBrand(): boolean {
  const brand = (process.env.NEXT_PUBLIC_BRAND || "").toLowerCase();
  return brand === "flame9" || brand === "cafecookswift" || brand === "cafe-cook";
}

/** True when Supabase REST + Postgres (VPS, Neon, or Supabase hosted) — never SQLite. */
export function isCloudPostgresDeployment(): boolean {
  if (isCloudDeployment()) return true;
  if (process.env.NEXT_PUBLIC_USE_LOCAL_SQLITE === "false") return true;
  if (isRestaurantProductBrand() && process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) return true;
  return hasCloudPostgresUrl();
}

/** Local file DB via better-sqlite3 + /api/local-sqlite (default when no cloud URL). */
export function isLocalSqliteEnabled(): boolean {
  if (isCloudPostgresDeployment()) return false;
  if (isCloudDeployment()) return false;
  if (process.env.NEXT_PUBLIC_USE_LOCAL_SQLITE === "false") return false;
  if (process.env.NEXT_PUBLIC_USE_LOCAL_SQLITE === "true") return true;
  return !process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
}

/** Hosted restaurant (Docker/VPS) — never fall back to SQLite/mock when explicitly on Postgres. */
export function isFlame9PostgresServer(): boolean {
  const brand = (process.env.NEXT_PUBLIC_BRAND || "").toLowerCase();
  if (brand !== "flame9" && brand !== "cafecookswift" && brand !== "cafe-cook") {
    return false;
  }
  if (process.env.NEXT_PUBLIC_USE_LOCAL_SQLITE === "false") return true;
  if (isCloudDeployment() && hasCloudPostgresUrl()) return true;
  const db = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || "";
  return db.includes("postgresql://") && (db.includes("@db:") || db.includes("neon.tech"));
}

/** Browser app uses mock Supabase + SQLite file instead of cloud PostgREST. */
export function usesLocalDatabase(): boolean {
  if (isCloudPostgresDeployment()) return false;
  if (process.env.NEXT_PUBLIC_USE_MOCK === "false" && isFlame9PostgresServer()) return false;
  if (isMockSupabaseEnabled() || isLocalSqliteEnabled()) return true;
  if (isRestaurantProductBrand() && process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) return false;
  return false;
}

/** Vercel + Neon: same-origin `/supabase` API instead of hosted Supabase / GoTrue. */
export function isNeonSupabaseBridge(): boolean {
  if (process.env.NEXT_PUBLIC_NEON_SUPABASE_BRIDGE === "true") return true;
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").toLowerCase();
  return url.includes("neon-placeholder") || url.endsWith("/supabase");
}
