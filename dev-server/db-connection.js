// A lot of this file is AI generated, specifically ChatGPT.
// im sorry i never learned how to use postgresql and it's weird :sob:
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "path";
import fs from "node:fs/promises";
import { Pool } from "pg";

const exec = promisify(execFile);

const dataDir = path.resolve(process.cwd(), "dev-server", "db");

let db;

async function ensurePostgres() {
  await fs.mkdir(dataDir, { recursive: true });
  
  // if PG_VERSION DNE, it's assumed db does not have a database
  try {
    await fs.access(path.join(dataDir, "PG_VERSION"));
  } catch {
    await fs.mkdir(dataDir, { recursive: true });

    await exec("initdb", [
      "-D", dataDir,
      "-U", "postgres",
      "-A", "trust",
    ]);
    console.log("[PostgreSQL initialized]");
  }

  // if pg_ctl status throws, then that means db has not started
  try {
    await exec("pg_ctl", ["-D", dataDir, "status"]);
    console.log("[PostgreSQL already started]");
    return;
  } catch {}

  await exec("pg_ctl", [
    "-D", dataDir,
    "-l", path.join(dataDir, "postgres.log"),
    "start",
    "-w",
  ]);

  console.log("[PostgreSQL started]");
}

export async function getPostgres() {
  await ensurePostgres();

  db = new Pool({
    host: "localhost",
    port: 5432,
    database: "postgres",
    user: "postgres",
  });

  await db.query("SELECT 1"); // trivial query to test connectivity

  return db;
}

export async function stopPostgres() {
  try {
    await db.end();
    await exec("pg_ctl", ["-D", dataDir, "stop", "-w"]);
    console.log("[PostgreSQL shut down]");
  } catch {
    console.log("[PostgreSQL shut down failed]");
    console.log("Try running: pg_ctl -D dev-server/db stop");
  }
}