import { getLine, getNode, type CallerNode, type Intent, type Scenario } from "./scenario";

export type Outcome = "ended_safely" | "went_along" | "stopped";

export type DrillState = {
  /** The caller line being played, or the last one heard once the call is over. */
  current: string;
  /** Caller lines in the order they were heard. */
  visited: string[];
  /** Unclear replies to the current line. */
  unclearCount: number;
  outcome: Outcome | null;
  endedBy: "participant" | "caller" | null;
};

export type DrillEvent =
  | { type: "intent"; intent: Intent }
  | { type: "hang_up" }
  | { type: "stop" };

export function startDrill(scenario: Scenario): DrillState {
  getLine(scenario, scenario.start);
  return { current: scenario.start, visited: [scenario.start], unclearCount: 0, outcome: null, endedBy: null };
}

/** Pure transition: no network, time or DOM access. */
export function step(scenario: Scenario, state: DrillState, event: DrillEvent): DrillState {
  if (state.outcome) return state;
  if (event.type === "stop") return { ...state, outcome: "stopped", endedBy: "participant" };
  if (event.type === "hang_up") return { ...state, outcome: "ended_safely", endedBy: "participant" };
  if (event.intent === "unclear") return { ...state, unclearCount: state.unclearCount + 1 };

  const next = getNode(scenario, getLine(scenario, state.current).next[event.intent]);
  if (next.kind === "end") return { ...state, outcome: next.outcome, endedBy: "caller" };
  return { ...state, current: next.id, visited: [...state.visited, next.id], unclearCount: 0 };
}

export type ReplayLine = { node: CallerNode; firstGoodExit: boolean };

export function buildReplay(scenario: Scenario, state: DrillState): ReplayLine[] {
  const nodes = state.visited.map((id) => getLine(scenario, id));
  const first = nodes.findIndex((n) => n.goodExit);
  return nodes.map((node, i) => ({ node, firstGoodExit: i === first }));
}
