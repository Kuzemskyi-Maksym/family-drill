import { z } from "zod";

export const LOCALES = ["en", "uk"] as const;
export type Locale = (typeof LOCALES)[number];

export const SPOKEN_INTENTS = ["refuse", "verify", "doubt", "comply"] as const;
export type SpokenIntent = (typeof SPOKEN_INTENTS)[number];
/** "stopped" is never shared. */
export const SHARED_OUTCOMES = ["ended_safely", "went_along"] as const;
export type SharedOutcome = (typeof SHARED_OUTCOMES)[number];
export type Intent = SpokenIntent | "unclear";

export const flagSchema = z.enum(["urgency", "authority", "fear", "secrecy", "secret_request", "money_request"]);
export type Flag = z.infer<typeof flagSchema>;

const localized = z.strictObject({ en: z.string().min(1), uk: z.string().min(1) });
const id = z.string().regex(/^[a-z][a-z0-9-]*$/);

const callerNode = z.strictObject({
  id,
  kind: z.literal("line"),
  /** True when hanging up at this line is clearly the right thing to do. */
  goodExit: z.boolean(),
  flags: z.array(flagSchema).min(1),
  text: localized,
  replies: z
    .array(z.strictObject({ intent: z.enum(SPOKEN_INTENTS), en: z.string().min(1), uk: z.string().min(1) }))
    .length(4)
    .refine((r) => new Set(r.map((x) => x.intent)).size === 4, "one reply per intent"),
  next: z.strictObject({ refuse: id, verify: id, doubt: id, comply: id }),
});

const endNode = z.strictObject({
  id,
  kind: z.literal("end"),
  outcome: z.enum(["ended_safely", "went_along"]),
});

export const scenarioSchema = z.strictObject({
  id,
  title: localized,
  summary: localized,
  start: id,
  reviewed: z.strictObject({ en: z.boolean(), uk: z.boolean() }),
  nodes: z.array(z.discriminatedUnion("kind", [callerNode, endNode])),
});

export type CallerNode = z.infer<typeof callerNode>;
export type Scenario = z.infer<typeof scenarioSchema>;

export function getNode(scenario: Scenario, nodeId: string) {
  const node = scenario.nodes.find((n) => n.id === nodeId);
  if (!node) throw new Error(`Unknown node "${nodeId}" in "${scenario.id}"`);
  return node;
}

export function getLine(scenario: Scenario, nodeId: string): CallerNode {
  const node = getNode(scenario, nodeId);
  if (node.kind !== "line") throw new Error(`Node "${nodeId}" is not a caller line`);
  return node;
}
