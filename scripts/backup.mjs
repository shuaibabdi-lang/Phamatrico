// Writes a full database dump to ./backups/phamatrico-<timestamp>.sql.gz (keeps the newest 30).
// Needs pg_dump on the PATH, or Docker with the phamatrico-db container:  node scripts/backup.mjs
// For the hosted database, use the provider's scheduled backups as well (see README).
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, mkdirSync, readdirSync, rmSync } from "node:fs";
import { createGzip } from "node:zlib";
import { pipeline } from "node:stream/promises";
import path from "node:path";

if (!process.env.DATABASE_URL) {
  try { (await import("dotenv")).config({ path: ".env.local" }); } catch { /* optional */ }
}
const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL is not set."); process.exit(1); }

const dir = path.resolve("backups");
mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
const file = path.join(dir, `phamatrico-${stamp}.sql.gz`);

const hasPgDump = spawnSync("pg_dump", ["--version"]).status === 0;
const u = new URL(url);
const child = hasPgDump
  ? spawn("pg_dump", ["--no-owner", "--no-privileges", url])
  : spawn("docker", ["exec", "phamatrico-db", "pg_dump", "--no-owner", "--no-privileges", "-U", decodeURIComponent(u.username), u.pathname.slice(1)]);
let err = "";
child.stderr.on("data", (d) => (err += d));
const done = new Promise((res) => child.on("close", res));
await pipeline(child.stdout, createGzip(), createWriteStream(file));
const code = await done;
if (code !== 0) { rmSync(file, { force: true }); console.error(`Backup failed (exit ${code}). ${err}`); process.exit(1); }

const old = readdirSync(dir).filter((f) => f.startsWith("phamatrico-") && f.endsWith(".sql.gz")).sort().reverse().slice(30);
for (const f of old) rmSync(path.join(dir, f));
console.log(`Backup written: ${file}`);
