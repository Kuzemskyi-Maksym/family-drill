import { expect, it } from "vitest";
import { buildReplay, startDrill, step } from "@/lib/engine";
import { scenarios } from "@/lib/scenarios";

const s = scenarios[0];

it("hanging up is always a safe ending", () => {
  const end = step(s, startDrill(s), { type: "hang_up" });
  expect(end).toMatchObject({ outcome: "ended_safely", endedBy: "participant" });
});

it("stopping is recorded separately from hanging up", () => {
  expect(step(s, startDrill(s), { type: "stop" }).outcome).toBe("stopped");
});

it("an unclear reply never moves the call on, and the count resets on the next line", () => {
  const start = startDrill(s);
  const unclear = step(s, start, { type: "intent", intent: "unclear" });
  expect(unclear).toEqual({ ...start, unclearCount: 1 });
  expect(step(s, unclear, { type: "intent", intent: "doubt" }).unclearCount).toBe(0);
});

it("ignores events after the call has ended", () => {
  const end = step(s, startDrill(s), { type: "hang_up" });
  expect(step(s, end, { type: "intent", intent: "comply" })).toBe(end);
});

it("does not change the previous state", () => {
  const start = Object.freeze(startDrill(s));
  Object.freeze(start.visited);
  expect(step(s, start, { type: "intent", intent: "comply" }).visited).toHaveLength(2);
  expect(start.visited).toHaveLength(1);
});

it("replay has no good exit when the call ended on the opening line", () => {
  const end = step(s, startDrill(s), { type: "hang_up" });
  expect(buildReplay(s, end).some((l) => l.firstGoodExit)).toBe(false);
});
