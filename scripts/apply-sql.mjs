// Applies one migration file to the database in a single transaction: all of it or nothing.
//
//   node scripts/apply-sql.mjs supabase/migrations/20261206000020_marketplace_products.sql
//
// Uses ADMIN_DATABASE_URL, or else DATABASE_URL, from .env.local (a role that owns the schema, e.g. postgres).
// Records the version in supabase_migrations.schema_migrations when that table exists,
// so a later `supabase db push` does not try to apply the file again.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import pg from "pg";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* env may come from the shell */
}

const file = process.argv[2];
if (!file) throw new Error("usage: node scripts/apply-sql.mjs <file.sql>");
const url = process.env.ADMIN_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("ADMIN_DATABASE_URL or DATABASE_URL is not set (.env.local)");
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);

const client = new pg.Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } });
await client.connect();
try {
  await client.query("begin");
  await client.query(readFileSync(file, "utf8"));
  const [, version, name] = basename(file).match(/^(\d+)_(.+)\.sql$/) ?? [];
  const { rows } = await client.query("select to_regclass('supabase_migrations.schema_migrations') is not null as ok");
  if (version && rows[0].ok) {
    await client.query(
      "insert into supabase_migrations.schema_migrations (version, name) values ($1, $2) on conflict (version) do nothing",
      [version, name],
    );
  }
  await client.query("commit");
  console.log(`applied ${basename(file)}`);
} catch (error) {
  await client.query("rollback").catch(() => {});
  console.error(`rolled back, nothing changed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
