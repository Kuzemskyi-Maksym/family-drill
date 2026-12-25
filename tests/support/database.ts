// The real migrations in PGlite (Postgres in memory), behind the small part of Supabase's Data API that the app uses.
// Requests run as service_role, so grants and constraints apply exactly as written.
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export const TEST_KEY = "sb_secret_local_tests_only";
/** Starting Postgres takes a few seconds, and longer on a busy computer. */
export const DATABASE_START_MS = 60_000;
const MIGRATIONS = "supabase/migrations";

/** What a Supabase project has before the first migration, including its generous default grants. */
const SUPABASE_BASELINE = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  create schema cron;
  create table cron.job (name text primary key, schedule text, command text);
  create function cron.schedule(name text, schedule text, command text) returns void language sql
    as 'insert into cron.job values ($1, $2, $3)';
`;

export async function createDatabase(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_BASELINE);
  for (const file of readdirSync(MIGRATIONS).sort()) {
    // PGlite has no pg_cron. The stub above records what would be scheduled.
    await db.exec(readFileSync(`${MIGRATIONS}/${file}`, "utf8").replace("create extension if not exists pg_cron with schema pg_catalog;", ""));
  }
  return db;
}

function identifier(name: string): string {
  if (!/^[a-z_]+$/.test(name)) throw new Error(`Unsupported name: ${name}`);
  return `"${name}"`;
}

async function answer(db: PGlite, request: IncomingMessage): Promise<unknown[]> {
  const url = new URL(request.url!, "http://localhost");
  const table = identifier(url.pathname.replace("/rest/v1/", ""));
  let sql: string;
  let values: unknown[];
  if (request.method === "POST") {
    let body = "";
    for await (const chunk of request) body += chunk;
    const row: Record<string, unknown> = JSON.parse(body);
    values = Object.values(row);
    sql = `insert into public.${table} (${Object.keys(row).map(identifier)}) values (${values.map((_, i) => `$${i + 1}`)})`;
  } else {
    const filters = [...url.searchParams].filter(([k]) => k !== "select");
    values = [];
    const where = filters.map(([column, filter]) => {
      const [, op, value] = /^(eq|gt)\.(.*)$/.exec(filter) ?? [];
      if (!op) throw new Error(`Unsupported filter: ${filter}`);
      values.push(value);
      return `${identifier(column)} ${op === "eq" ? "=" : ">"} $${values.length}`;
    });
    sql = `select ${url.searchParams.get("select")!.split(",").map(identifier)} from public.${table} where ${where.join(" and ")}`;
  }
  return db.transaction(async (tx) => {
    await tx.exec("set local role service_role");
    return (await tx.query(sql, values)).rows;
  });
}

export async function startApi(db: PGlite, port = 0): Promise<{ url: string; close: () => Promise<void> }> {
  const server = createServer(async (request, response: ServerResponse) => {
    const send = (status: number, body?: unknown, headers = {}) => {
      response.writeHead(status, { "Content-Type": "application/json", ...headers });
      response.end(body === undefined ? undefined : JSON.stringify(body));
    };
    if (request.url === "/") return send(200, {});
    if (request.headers.apikey !== TEST_KEY) return send(401, { code: "401", message: "Bad key" });
    try {
      const rows = await answer(db, request);
      if (request.method === "POST") send(201);
      else if (request.method === "HEAD") send(200, undefined, { "Content-Range": `*/${rows.length}` });
      else send(200, rows);
    } catch (error) {
      const { code = "XX000", message, detail } = error as { code?: string; message: string; detail?: string };
      send(code.startsWith("235") ? 409 : 400, { code, message, details: detail ?? null, hint: null });
    }
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
