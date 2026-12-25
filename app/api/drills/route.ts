import { z } from "zod";
import { LOCALES } from "@/lib/scenario";
import { scenarios } from "@/lib/scenarios";
import { createDrill } from "@/lib/server/drills";
import { readJson, reply, unavailable } from "@/lib/server/http";

const body = z.strictObject({
  scenarioId: z.string().refine((id) => scenarios.some((s) => s.id === id)),
  locale: z.enum(LOCALES),
});

export async function POST(request: Request) {
  const input = await readJson(request, body);
  if (!input) return reply(400, { error: "invalid" });
  try {
    const drill = await createDrill(input);
    if (!drill) return reply(429, { error: "too_many" });
    return reply(201, { participantPath: `/d/${drill.token}`, resultsPath: `/r/${drill.resultsToken}` });
  } catch (error) {
    return unavailable(error);
  }
}
