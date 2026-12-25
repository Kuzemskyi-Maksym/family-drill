import "server-only";
import { createClient, type PostgrestError } from "@supabase/supabase-js";
import { z } from "zod";
import { LOCALES, SHARED_OUTCOMES, flagSchema, type Flag, type Locale, type SharedOutcome } from "@/lib/scenario";
import { scenarios } from "@/lib/scenarios";
import { createToken, hashToken, isToken } from "./tokens";

export type DrillLink = { scenarioId: string; locale: Locale };
export type SharedResult = { outcome: SharedOutcome; flags: Flag[] };

const drillRow = z.object({ id: z.uuid(), scenario_id: z.string(), locale: z.enum(LOCALES) });
const resultRow = z.object({ outcome: z.enum(SHARED_OUTCOMES), flags: z.array(flagSchema) });

function connect() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY are not set");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

/** Keeps only the error code: database messages can repeat the values that were sent. */
function fail(error: PostgrestError): never {
  throw new Error(`Database request failed (${error.code || "no response"})`);
}

/** Finds a drill that has not expired, by one kind of token only. The database's own clock decides. */
async function findRow(column: "token_hash" | "results_token_hash", token: string) {
  if (!isToken(token)) return null;
  const { data, error } = await connect()
    .from("drills")
    .select("id,scenario_id,locale")
    .eq(column, hashToken(token))
    .gt("expires_at", "now")
    .maybeSingle();
  if (error) fail(error);
  return data ? drillRow.parse(data) : null;
}

const HOUR_MS = 3_600_000;

/** A backup for the host's per-IP limit. 0 turns new links off. */
function maxLinksPerHour(): number {
  const value = process.env.MAX_NEW_LINKS_PER_HOUR?.trim() || "200";
  if (!/^\d{1,6}$/.test(value)) throw new Error("MAX_NEW_LINKS_PER_HOUR must be a whole number");
  return Number(value);
}

/**
 * Counts every link made in the last hour, whoever made it, so no address is stored.
 * Requests that arrive at the same instant are counted before each other's rows exist, so a burst can pass the limit slightly.
 */
async function limitReached(): Promise<boolean> {
  const max = maxLinksPerHour();
  const { count, error } = await connect()
    .from("drills")
    .select("id", { count: "exact", head: true })
    .gt("created_at", new Date(Date.now() - HOUR_MS).toISOString());
  if (error) fail(error);
  if (count === null) throw new Error("Database request failed (no count)");
  return count >= max;
}

/** Returns null when the whole site has made too many links in the last hour. */
export async function createDrill({ scenarioId, locale }: DrillLink): Promise<{ token: string; resultsToken: string } | null> {
  if (await limitReached()) return null;
  const token = createToken();
  const resultsToken = createToken();
  const { error } = await connect().from("drills").insert({
    token_hash: hashToken(token),
    results_token_hash: hashToken(resultsToken),
    scenario_id: scenarioId,
    locale,
  });
  if (error) fail(error);
  return { token, resultsToken };
}

export async function findDrill(token: string): Promise<DrillLink | null> {
  const row = await findRow("token_hash", token);
  // A scenario may have been removed since the link was made.
  if (!row || !scenarios.some((s) => s.id === row.scenario_id)) return null;
  return { scenarioId: row.scenario_id, locale: row.locale };
}

/** Only the first result is kept, so the participant always knows what the organiser can see. */
export async function shareResult(token: string, result: SharedResult): Promise<"shared" | "already_shared" | "invalid" | null> {
  const row = await findRow("token_hash", token);
  const scenario = row && scenarios.find((s) => s.id === row.scenario_id);
  if (!row || !scenario) return null;

  const flags = [...new Set(result.flags)];
  const possible = new Set(scenario.nodes.flatMap((n) => (n.kind === "line" ? n.flags : [])));
  if (!flags.length || flags.some((f) => !possible.has(f))) return "invalid";

  const { error } = await connect().from("results").insert({ drill_id: row.id, outcome: result.outcome, flags });
  if (!error) return "shared";
  if (error.code === "23505") return "already_shared";
  if (error.code === "23503") return null; // the drill expired and was deleted a moment ago
  return fail(error);
}

/** `result` is null until the participant shares. Nothing here says whether the link was opened. */
export async function findResult(resultsToken: string): Promise<{ locale: Locale; result: SharedResult | null } | null> {
  const row = await findRow("results_token_hash", resultsToken);
  if (!row) return null;
  const { data, error } = await connect().from("results").select("outcome,flags").eq("drill_id", row.id).maybeSingle();
  if (error) fail(error);
  return { locale: row.locale, result: data ? resultRow.parse(data) : null };
}
