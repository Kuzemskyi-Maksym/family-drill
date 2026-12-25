import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildReplay, startDrill, step, type DrillState } from "@/lib/engine";
import { getLine, LOCALES, SPOKEN_INTENTS, type Scenario } from "@/lib/scenario";
import { scenarios } from "@/lib/scenarios";

/** Walks every possible conversation. Throws if one never ends. */
function allConversations(s: Scenario): DrillState[] {
  const done: DrillState[] = [];
  const walk = (state: DrillState) => {
    if (state.outcome) return void done.push(state);
    if (state.visited.length > s.nodes.length) throw new Error(`Loop: ${state.visited.join(" > ")}`);
    for (const intent of SPOKEN_INTENTS) walk(step(s, state, { type: "intent", intent }));
  };
  walk(startDrill(s));
  return done;
}

it("registers every scenario file", () => {
  const files = readdirSync("content/scenarios").map((f) => f.replace(".json", ""));
  expect(scenarios.map((s) => s.id).sort()).toEqual(files.sort());
});

describe.each(scenarios)("$id", (s) => {
  const lines = s.nodes.filter((n) => n.kind === "line");
  const ends = allConversations(s);

  it("has unique node ids and reaches every node", () => {
    expect(new Set(s.nodes.map((n) => n.id)).size).toBe(s.nodes.length);
    expect(new Set(ends.flatMap((e) => e.visited)).size).toBe(lines.length);
    expect(new Set(ends.map((e) => e.outcome))).toEqual(new Set(["ended_safely", "went_along"]));
  });

  it("marks a good moment to hang up in every full conversation", () => {
    for (const e of ends) expect(buildReplay(s, e).filter((l) => l.firstGoodExit)).toHaveLength(1);
  });

  it("only goes along after an explicit request for a code or money", () => {
    for (const e of ends.filter((x) => x.outcome === "went_along")) {
      const { flags } = getLine(s, e.current);
      expect(flags.includes("secret_request") || flags.includes("money_request")).toBe(true);
    }
  });

  it("always ends safely for someone who keeps refusing or checking", () => {
    for (const intent of ["refuse", "verify"] as const) {
      let state = startDrill(s);
      while (!state.outcome) state = step(s, state, { type: "intent", intent });
      expect(state.outcome).toBe("ended_safely");
    }
  });

  it.each(LOCALES)("keeps caller lines short and free of digits (%s)", (locale) => {
    for (const n of lines) {
      expect(n.text[locale].split(/\s+/).length, n.id).toBeLessThanOrEqual(30);
      expect(n.text[locale], n.id).not.toMatch(/\d/);
    }
  });
});
