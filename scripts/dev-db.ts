import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Starts a local PostgreSQL instance from an ASCII-only directory under LOCALAPPDATA
 * so Windows C binaries (initdb/postgres) avoid non-ASCII path issues in OneDrive folders.
 */
async function main() {
  const pkgRoot = path.resolve(
    process.cwd(),
    "node_modules",
    "@embedded-postgres",
    "windows-x64",
    "native"
  );

  if (!fs.existsSync(pkgRoot)) {
    throw new Error(`Missing @embedded-postgres/windows-x64 binaries at ${pkgRoot}`);
  }

  const baseDir = path.join(process.env.LOCALAPPDATA || os.tmpdir(), "folio-pg");
  const nativeDir = path.join(baseDir, "native");
  const dataDir = path.join(baseDir, "data");
  const pwFile = path.join(baseDir, "pgpass.txt");
  const binDir = path.join(nativeDir, "bin");
  const initdbBin = path.join(binDir, "initdb.exe");
  const postgresBin = path.join(binDir, "postgres.exe");
  const psqlBin = path.join(binDir, "psql.exe");

  fs.mkdirSync(baseDir, { recursive: true });

  if (!fs.existsSync(initdbBin)) {
    console.info(`Copying PostgreSQL binaries to ${nativeDir}...`);
    fs.cpSync(pkgRoot, nativeDir, { recursive: true });
  }

  if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
    fs.writeFileSync(pwFile, "postgres\n", "utf8");
    execFileSync(
      initdbBin,
      [
        `--pgdata=${dataDir}`,
        "--auth=password",
        "--username=postgres",
        `--pwfile=${pwFile}`,
        "--encoding=UTF8",
        "--lc-messages=C",
      ],
      { stdio: "inherit" }
    );
  }

  console.info("Starting local PostgreSQL on port 5432...");
  const pgProc = spawn(postgresBin, ["-D", dataDir, "-p", "5432", "-h", "127.0.0.1"], {
    stdio: "inherit",
  });

  // Wait until PostgreSQL accepts connections, then ensure database "folio" exists
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 400));
    try {
      execFileSync(
        psqlBin,
        ["-h", "127.0.0.1", "-p", "5432", "-U", "postgres", "-d", "postgres", "-c", "SELECT 1;"],
        { env: { ...process.env, PGPASSWORD: "postgres" }, stdio: "ignore" }
      );
      break;
    } catch {
      // keep waiting
    }
  }

  try {
    execFileSync(
      psqlBin,
      [
        "-h",
        "127.0.0.1",
        "-p",
        "5432",
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-c",
        "CREATE DATABASE folio;",
      ],
      { env: { ...process.env, PGPASSWORD: "postgres" }, stdio: "ignore" }
    );
    console.info("Created database 'folio'.");
  } catch {
    // Database already exists
  }

  console.info("Local PostgreSQL ready at postgresql://postgres:postgres@localhost:5432/folio");

  const shutdown = () => {
    pgProc.kill("SIGTERM");
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  pgProc.on("exit", (code) => process.exit(code ?? 0));
}

main().catch((err) => {
  console.error("Failed to start local PostgreSQL:", err);
  process.exit(1);
});
