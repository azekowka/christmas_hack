// Local sign-in without the password of better_auth_app.
//
//   node scripts/local-auth-role.mjs
//
// The app connects to Postgres as better_auth_app (search_path = better_auth). Its
// password lives in Vercel, and resetting it would log production out. This creates
// a second login role, better_auth_local, that inherits better_auth_app's rights and
// search_path, gives it a fresh random password, and writes DATABASE_URL for it into
// .env.local. Run again to rotate the password. Prints no secrets.
//
// Needs ADMIN_DATABASE_URL in .env.local (the postgres role).
// Undo: drop role better_auth_local;
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";

const ENV_FILE = ".env.local";
const ROLE = "better_auth_local";

process.loadEnvFile(ENV_FILE);
const adminUrl = process.env.ADMIN_DATABASE_URL;
if (!adminUrl) throw new Error(`ADMIN_DATABASE_URL is not set (${ENV_FILE}): the connection string of the postgres role`);

const admin = new URL(adminUrl);
const local = /^(localhost|127\.0\.0\.1)$/.test(admin.hostname);
const ssl = local ? false : { rejectUnauthorized: false };
// hex: nothing to escape in SQL or in the URL
const password = randomBytes(24).toString("hex");

// Supabase's pooler wants "<role>.<project ref>" as the user name; a direct connection just "<role>"
const ref = decodeURIComponent(admin.username).split(".")[1];
const appUrl = new URL(adminUrl);
appUrl.username = ref ? `${ROLE}.${ref}` : ROLE;
appUrl.password = password;

const client = new pg.Client({ connectionString: adminUrl, ssl });
await client.connect();
try {
  await client.query("begin");
  const { rowCount } = await client.query("select 1 from pg_roles where rolname = $1", [ROLE]);
  await client.query(`${rowCount ? "alter" : "create"} role ${ROLE} login inherit password '${password}'`);
  await client.query(`grant better_auth_app to ${ROLE}`);
  await client.query(`alter role ${ROLE} set search_path = better_auth`);
  await client.query("commit");
} catch (error) {
  await client.query("rollback").catch(() => {});
  throw error;
} finally {
  await client.end();
}

// replace DATABASE_URL (or add it), keep every other line and the file's line endings
const text = readFileSync(ENV_FILE, "utf8");
const eol = text.includes("\r\n") ? "\r\n" : "\n";
const line = `DATABASE_URL=${appUrl.toString()}`;
const next = /^[ \t]*DATABASE_URL[ \t]*=.*$/m.test(text)
  ? text.replace(/^[ \t]*DATABASE_URL[ \t]*=.*$/m, line)
  : `${text.replace(/\s*$/, "")}${eol}${line}${eol}`;
writeFileSync(ENV_FILE, next);

// the pooler may need a moment to see a new role
for (let attempt = 1; ; attempt++) {
  const check = new pg.Client({ connectionString: appUrl.toString(), ssl });
  try {
    await check.connect();
    const { rows } = await check.query('select current_user, current_setting(\'search_path\') as path, (select count(*) from "user")::int as users');
    console.log(`DATABASE_URL in ${ENV_FILE} now connects as ${rows[0].current_user} (search_path ${rows[0].path}, ${rows[0].users} users). Restart npm run dev.`);
    break;
  } catch (error) {
    if (attempt >= 5) {
      console.error(`DATABASE_URL was written, but connecting with it failed: ${error.message}`);
      process.exitCode = 1;
      break;
    }
    await new Promise((r) => setTimeout(r, 3000));
  } finally {
    await check.end().catch(() => {});
  }
}
