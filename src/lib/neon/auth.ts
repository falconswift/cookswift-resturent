import crypto from "crypto";
import { neonQuery } from "@/lib/neon/db";

export function hashNeonPassword(password: string): string {
  return crypto.createHash("sha256").update(password).digest("hex");
}

export type NeonAuthUser = { id: string; email: string };

export type NeonAuthSignInResult = {
  user: NeonAuthUser;
  profile: { shopId: string | null; name: string | null; role: string | null };
};

export async function neonAuthSignIn(
  email: string,
  password: string
): Promise<NeonAuthUser | null> {
  const full = await neonAuthSignInWithProfile(email, password);
  return full?.user ?? null;
}

/** One round-trip for login (better on Vercel cold start). */
export async function neonAuthSignInWithProfile(
  email: string,
  password: string
): Promise<NeonAuthSignInResult | null> {
  const normalized = email.trim().toLowerCase();
  const pass = password.trim();
  if (!normalized || !pass) return null;

  const rows = await neonQuery(
    `SELECT u.id, u.email, u.encrypted_password,
            p.shop_id, p.name, p.role
     FROM auth.users u
     LEFT JOIN user_profiles p ON p.id = u.id
     WHERE u.email = $1
     LIMIT 1`,
    [normalized]
  );
  if (rows.length === 0) return null;

  const userRow = rows[0];
  const enc = userRow.encrypted_password as string | null | undefined;
  if (enc && enc !== hashNeonPassword(pass)) return null;

  return {
    user: {
      id: String(userRow.id),
      email: String(userRow.email),
    },
    profile: {
      shopId: userRow.shop_id != null ? String(userRow.shop_id) : null,
      name: userRow.name != null ? String(userRow.name) : null,
      role: userRow.role != null ? String(userRow.role) : null,
    },
  };
}

export function encodeNeonAccessToken(user: NeonAuthUser): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: user.id, email: user.email, role: "authenticated" }),
    "utf8"
  ).toString("base64url");
  return `neon.${payload}`;
}

export function decodeNeonAccessToken(token: string): NeonAuthUser | null {
  const raw = token.trim();
  if (!raw.startsWith("neon.")) return null;
  try {
    const json = Buffer.from(raw.slice(5), "base64url").toString("utf8");
    const data = JSON.parse(json) as { sub?: string; email?: string };
    if (!data.sub || !data.email) return null;
    return { id: data.sub, email: data.email };
  } catch {
    return null;
  }
}

export async function neonAuthUserProfile(userId: string): Promise<{
  shopId: string | null;
  name: string | null;
  role: string | null;
}> {
  const rows = await neonQuery(
    "SELECT shop_id, name, role FROM user_profiles WHERE id = $1 LIMIT 1",
    [userId]
  );
  if (!rows[0]) {
    return { shopId: null, name: null, role: null };
  }
  const row = rows[0];
  return {
    shopId: row.shop_id != null ? String(row.shop_id) : null,
    name: row.name != null ? String(row.name) : null,
    role: row.role != null ? String(row.role) : null,
  };
}