/**
 * Wipe business data on Neon; keep shops, company_details, user_profiles, user_shops, auth.users.
 * Usage: DIRECT_DATABASE_URL=... node scripts/neon-clean-business-data.mjs
 */
import pg from "pg";

const conn = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL;
if (!conn) {
  console.error("Set DIRECT_DATABASE_URL");
  process.exit(1);
}

const KEEP = new Set([
  "shops",
  "company_details",
  "user_profiles",
  "user_shops",
  "schema_migrations",
  "currencies",
  "units",
]);

const client = new pg.Client({ connectionString: conn, ssl: { rejectUnauthorized: false } });
await client.connect();

const { rows: tables } = await client.query(
  `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`
);

await client.query("BEGIN");
try {
  for (const { tablename } of tables) {
    if (KEEP.has(tablename)) continue;
    console.log("truncate", tablename);
    await client.query(`TRUNCATE TABLE public."${tablename}" RESTART IDENTITY CASCADE`);
  }
  await client.query("COMMIT");
  console.log("COMMIT ok");
} catch (e) {
  await client.query("ROLLBACK");
  throw e;
}

const verify = async (sql, label) => {
  const r = await client.query(sql);
  console.log(label, r.rows);
};

await verify("SELECT count(*)::int AS n FROM shops", "shops");
await verify("SELECT count(*)::int AS n FROM user_profiles", "user_profiles");
await verify("SELECT count(*)::int AS n FROM products", "products");
await verify("SELECT count(*)::int AS n FROM register_sessions", "register_sessions");
await verify("SELECT count(*)::int AS n FROM invoices", "invoices");
await verify("SELECT email FROM auth.users ORDER BY email", "auth.users");
await verify(
  "SELECT name FROM company_details LIMIT 3",
  "company_details"
);

await client.end();
console.log("Done.");