import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");
const env = {};
for (const l of fs.readFileSync(path.join(ROOT, ".env.evolution"), "utf8").split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.+)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const adminUrl = `postgresql://${encodeURIComponent(env.EVOLUTION_DB_USER)}:${encodeURIComponent(env.EVOLUTION_DB_PASSWORD)}@127.0.0.1:5433/postgres`;
const allanaUrl = adminUrl.replace("/postgres", "/vez_allana_test");
const a = new pg.Client({ connectionString: adminUrl });
await a.connect();
await a.query("DROP DATABASE IF EXISTS vez_allana_test WITH (FORCE)");
await a.query("CREATE DATABASE vez_allana_test");
let status = 1;
try {
  const r = spawnSync("node", ["--test", "test/allana_persistencia.test.js"], {
    cwd: path.join(ROOT, "motor"),
    env: { ...process.env, VEZ_ALLANA_TEST_PG: allanaUrl },
    stdio: "inherit",
  });
  status = r.status ?? 1;
} finally {
  await a.query("DROP DATABASE IF EXISTS vez_allana_test WITH (FORCE)");
  await a.end();
}
process.exit(status);
