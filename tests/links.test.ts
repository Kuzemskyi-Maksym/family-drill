import type { PGlite } from "@electric-sql/pglite";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as createLink } from "@/app/api/drills/route";
import { POST as share } from "@/app/api/results/route";
import { findDrill, findResult } from "@/lib/server/drills";
import { proxy } from "@/proxy";
import { createDatabase, DATABASE_START_MS, startApi, TEST_KEY } from "./support/database";

let db: PGlite;
let api: Awaited<ReturnType<typeof startApi>>;
const logged: unknown[][] = [];

const post = (body: unknown, type = "application/json") =>
  new Request("http://localhost/api", { method: "POST", headers: { "Content-Type": type }, body: JSON.stringify(body) });

async function newDrill(scenarioId = "bank-security", locale = "en") {
  const response = await createLink(post({ scenarioId, locale }));
  expect(response.status).toBe(201);
  const { participantPath, resultsPath } = await response.json();
  return { token: participantPath.replace("/d/", "") as string, resultsToken: resultsPath.replace("/r/", "") as string };
}
const expireAll = () => db.exec("update drills set created_at = now() - interval '7 days', expires_at = now()");
/** "not found" is a rewrite to an address without a page. */
async function visit(path: string) {
  const response = await proxy(new NextRequest(`http://localhost${path}`));
  if (response.headers.get("x-middleware-rewrite")?.endsWith("/link-not-found")) return "not found";
  return response.headers.get("x-middleware-next") === "1" ? "page" : response.status;
}

beforeAll(async () => {
  db = await createDatabase();
  api = await startApi(db);
}, DATABASE_START_MS);
afterAll(() => api.close());
beforeEach(async () => {
  vi.stubEnv("SUPABASE_URL", api.url);
  vi.stubEnv("SUPABASE_SECRET_KEY", TEST_KEY);
  await db.exec("truncate drills cascade");
  logged.length = 0;
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => void logged.push(args));
  }
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("creating a link", () => {
  it("makes two different long tokens and stores neither", async () => {
    const { token, resultsToken } = await newDrill();
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(resultsToken).toMatch(/^[\w-]{43}$/);
    expect(token).not.toBe(resultsToken);
    const stored = JSON.stringify((await db.query("select * from drills")).rows);
    expect(stored).not.toContain(token);
    expect(stored).not.toContain(resultsToken);
  });

  it.each([
    ["an unknown scenario", { scenarioId: "other", locale: "en" }],
    ["an unknown language", { scenarioId: "bank-security", locale: "de" }],
    ["extra text", { scenarioId: "bank-security", locale: "en", note: "For Anna" }],
    ["too much data", { scenarioId: "x".repeat(3000), locale: "en" }],
  ])("rejects %s", async (_, body) => {
    expect((await createLink(post(body))).status).toBe(400);
  });

  it("rejects a form posted from another site", async () => {
    expect((await createLink(post({ scenarioId: "bank-security", locale: "en" }, "text/plain"))).status).toBe(400);
  });
});

describe("the limit on new links", () => {
  const create = async () => (await createLink(post({ scenarioId: "bank-security", locale: "en" }))).status;
  const stored = async () => (await db.query<{ n: number }>("select count(*)::int as n from drills")).rows[0].n;
  /** Links with made-up hashes, all created at the given moment. */
  const addLinks = (amount: number, age: string) =>
    db.query(
      `insert into drills (token_hash, results_token_hash, scenario_id, locale, created_at, expires_at)
       select encode(sha256(('a' || $2 || n)::bytea), 'hex'), encode(sha256(('b' || $2 || n)::bytea), 'hex'), 'bank-security', 'en',
              now() - $2::interval, now() - $2::interval + interval '7 days'
       from generate_series(1, $1::int) n`,
      [amount, age],
    );

  it.each([["not set", undefined], ["empty", ""]])("is 200 an hour when the variable is %s", async (_, value) => {
    vi.stubEnv("MAX_NEW_LINKS_PER_HOUR", value);
    await addLinks(199, "5 minutes");
    expect(await create()).toBe(201);
    expect(await create()).toBe(429);
    expect(await stored()).toBe(200);
  });

  it("comes from the variable, covers the whole site and says why", async () => {
    vi.stubEnv("MAX_NEW_LINKS_PER_HOUR", "2");
    const { token } = await newDrill();
    await newDrill("relative-trouble", "uk");
    const refused = await createLink(post({ scenarioId: "bank-security", locale: "uk" }));
    expect([refused.status, await refused.json()]).toEqual([429, { error: "too_many" }]);
    expect(await stored()).toBe(2);
    // Links that already exist keep working.
    expect(await visit(`/d/${token}`)).toBe("page");
    expect((await share(post({ token, outcome: "ended_safely", flags: ["fear"] }))).status).toBe(201);
  });

  it("counts only the last hour", async () => {
    vi.stubEnv("MAX_NEW_LINKS_PER_HOUR", "1");
    await addLinks(5, "61 minutes");
    expect(await create()).toBe(201);
    await db.exec("truncate drills cascade");
    await addLinks(1, "59 minutes");
    expect(await create()).toBe(429);
  });

  it("can turn new links off", async () => {
    vi.stubEnv("MAX_NEW_LINKS_PER_HOUR", "0");
    expect(await create()).toBe(429);
  });

  it.each(["many", "-1", "1.5"])("makes no links when the variable is '%s'", async (value) => {
    vi.stubEnv("MAX_NEW_LINKS_PER_HOUR", value);
    expect(await create()).toBe(503);
    expect(await stored()).toBe(0);
  });
});

describe("access with a token", () => {
  it("opens the matching page only", async () => {
    const a = await newDrill("relative-trouble", "uk");
    const b = await newDrill();
    expect(await visit(`/d/${a.token}`)).toBe("page");
    expect(await visit(`/r/${a.resultsToken}`)).toBe("page");
    expect(await findDrill(a.token)).toEqual({ scenarioId: "relative-trouble", locale: "uk" });

    expect(await visit(`/d/${a.resultsToken}`)).toBe("not found");
    expect(await visit(`/r/${a.token}`)).toBe("not found");
    expect((await share(post({ token: a.resultsToken, outcome: "ended_safely", flags: ["fear"] }))).status).toBe(404);

    await share(post({ token: a.token, outcome: "ended_safely", flags: ["fear"] }));
    expect((await findResult(b.resultsToken))?.result).toBeNull();
  });

  it.each(["", "short", "A".repeat(43), "%00", `${"A".repeat(43)}/extra`])("gives the same answer for the made-up token '%s'", async (token) => {
    expect(await visit(`/d/${token}`)).toBe("not found");
    expect(await visit(`/r/${token}`)).toBe("not found");
  });

  it("stops at the moment of expiry, before any cleanup", async () => {
    const { token, resultsToken } = await newDrill();
    await share(post({ token, outcome: "ended_safely", flags: ["fear"] }));
    await expireAll();
    expect(await visit(`/d/${token}`)).toBe("not found");
    expect(await visit(`/r/${resultsToken}`)).toBe("not found");
    expect((await share(post({ token, outcome: "ended_safely", flags: ["fear"] }))).status).toBe(404);
  });
});

describe("sharing", () => {
  it("shows nothing until the participant shares, even after the link was opened", async () => {
    const { token, resultsToken } = await newDrill();
    await visit(`/d/${token}`);
    expect(await findResult(resultsToken)).toEqual({ locale: "en", result: null });
  });

  it("removes repeated flags and keeps the first result", async () => {
    const { token, resultsToken } = await newDrill();
    const flags = ["authority", "fear", "urgency", "fear", "urgency", "secret_request", "urgency"];
    const first = await share(post({ token, outcome: "went_along", flags }));
    expect([first.status, await first.json()]).toEqual([201, { status: "shared" }]);
    const second = await share(post({ token, outcome: "ended_safely", flags: ["fear"] }));
    expect([second.status, await second.json()]).toEqual([200, { status: "already_shared" }]);
    expect((await findResult(resultsToken))?.result).toEqual({
      outcome: "went_along",
      flags: ["authority", "fear", "urgency", "secret_request"],
    });
  });

  it.each([
    ["a stopped call", { outcome: "stopped", flags: ["fear"] }],
    ["no flags", { outcome: "ended_safely", flags: [] }],
    ["a flag this scenario does not use", { outcome: "ended_safely", flags: ["money_request"] }],
    ["free text", { outcome: "ended_safely", flags: ["fear"], note: "text" }],
  ])("rejects %s", async (_, body) => {
    const { token } = await newDrill();
    expect((await share(post({ token, ...body }))).status).toBe(400);
  });
});

describe("when the database does not answer", () => {
  it("says so without logging tokens or the key", async () => {
    const { token } = await newDrill();
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_wrong");
    expect(await visit(`/d/${token}`)).toBe(503);
    expect((await share(post({ token, outcome: "ended_safely", flags: ["fear"] }))).status).toBe(503);
    expect((await createLink(post({ scenarioId: "bank-security", locale: "en" }))).status).toBe(503);
    vi.stubEnv("SUPABASE_URL", "");
    expect(await visit(`/d/${token}`)).toBe(503);
    expect(logged.length).toBeGreaterThan(0);
    expect(JSON.stringify(logged)).not.toContain(token);
    expect(JSON.stringify(logged)).not.toContain("sb_secret");
  });
});

it("normal use logs nothing", async () => {
  const { token, resultsToken } = await newDrill();
  await visit(`/d/${token}`);
  await share(post({ token, outcome: "ended_safely", flags: ["fear"] }));
  await visit(`/r/${resultsToken}`);
  expect(logged).toEqual([]);
});
