import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, DATABASE_START_MS } from "./support/database";

let db: PGlite;
const hash = (c: string) => c.repeat(64);
const addDrill = (extra = "", values = "") =>
  db.query<{ id: string }>(
    `insert into drills (token_hash, results_token_hash, scenario_id, locale${extra}) values ('${hash("a")}', '${hash("b")}', 'bank-security', 'en'${values}) returning id`,
  );
const addResult = (id: string, outcome: string, flags: string) =>
  db.query(`insert into results (drill_id, outcome, flags) values ($1, $2, ${flags})`, [id, outcome]);

beforeAll(async () => {
  db = await createDatabase();
}, DATABASE_START_MS);
beforeEach(async () => {
  await db.exec("reset role; truncate drills cascade");
});

describe("access", () => {
  it("has row level security on and no policies", async () => {
    const tables = await db.query("select relname, relrowsecurity from pg_class where relname in ('drills', 'results') order by 1");
    expect(tables.rows).toEqual([
      { relname: "drills", relrowsecurity: true },
      { relname: "results", relrowsecurity: true },
    ]);
    expect((await db.query("select * from pg_policies")).rows).toEqual([]);
  });

  it("lets the server read and add rows, and browsers do nothing", async () => {
    const { rows } = await db.query<{ role: string; allowed: string[] }>(`
      select role, array_agg(t || ' ' || p order by t, p) filter (where has_table_privilege(role, t, p)) as allowed
      from unnest(array['anon', 'authenticated', 'service_role']) role,
           unnest(array['drills', 'results']) t,
           unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) p
      group by role order by role`);
    expect(rows).toEqual([
      { role: "anon", allowed: null },
      { role: "authenticated", allowed: null },
      { role: "service_role", allowed: ["drills insert", "drills select", "results insert", "results select"] },
    ]);
  });

  it.each(["anon", "authenticated"])("%s cannot read drills or results", async (role) => {
    await addDrill();
    await db.exec(`set role ${role}`);
    await expect(db.query("select * from drills")).rejects.toThrow(/permission denied/);
    await expect(db.query("select * from results")).rejects.toThrow(/permission denied/);
  });
});

describe("drills", () => {
  it("expire after 7 days and never later", async () => {
    await addDrill();
    const { rows } = await db.query("select expires_at - created_at = interval '7 days' as week from drills");
    expect(rows).toEqual([{ week: true }]);
    await db.exec("truncate drills cascade");
    await expect(addDrill(", expires_at", ", now() + interval '8 days'")).rejects.toThrow(/check constraint/);
  });

  it("reject raw tokens and a shared hash for both links", async () => {
    const insert = (a: string, b: string) =>
      db.query("insert into drills (token_hash, results_token_hash, scenario_id, locale) values ($1, $2, 'bank-security', 'en')", [a, b]);
    await expect(insert("raw-token", hash("b"))).rejects.toThrow(/check constraint/);
    await expect(insert(hash("a"), hash("a"))).rejects.toThrow(/check constraint/);
  });
});

describe("results", () => {
  it.each([
    ["no flags", "'{}'"],
    ["seven flags", "array['urgency','authority','fear','secrecy','secret_request','money_request','fear']"],
    ["an unknown flag", "array['fear','other']"],
    ["an empty flag", "array['fear',null]"],
  ])("reject %s", async (_, flags) => {
    const id = (await addDrill()).rows[0].id;
    await expect(addResult(id, "ended_safely", flags)).rejects.toThrow(/check constraint/);
  });

  it("reject a stopped drill and a second result", async () => {
    const id = (await addDrill()).rows[0].id;
    await expect(addResult(id, "stopped", "array['fear']")).rejects.toThrow(/check constraint/);
    await addResult(id, "ended_safely", "array['urgency','authority','fear','secrecy','secret_request','money_request']");
    await expect(addResult(id, "went_along", "array['fear']")).rejects.toThrow(/duplicate key/);
  });
});

it("the hourly job deletes expired drills with their results and keeps the rest", async () => {
  const old = await addDrill(", created_at, expires_at", ", now() - interval '7 days', now()");
  await addResult(old.rows[0].id, "ended_safely", "array['fear']");
  await db.query(`insert into drills (token_hash, results_token_hash, scenario_id, locale) values ('${hash("c")}', '${hash("d")}', 'bank-security', 'uk')`);

  const { rows: jobs } = await db.query<{ schedule: string; command: string }>("select schedule, command from cron.job");
  expect(jobs).toHaveLength(1);
  expect(jobs[0].schedule).toBe("17 * * * *");
  await db.exec(jobs[0].command);
  expect((await db.query("select token_hash from drills")).rows).toEqual([{ token_hash: hash("c") }]);
  expect((await db.query("select * from results")).rows).toEqual([]);
});
