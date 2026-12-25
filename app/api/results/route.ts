import { z } from "zod";
import { flagSchema, SHARED_OUTCOMES } from "@/lib/scenario";
import { shareResult } from "@/lib/server/drills";
import { readJson, reply, unavailable } from "@/lib/server/http";

const body = z.strictObject({
  token: z.string().max(100),
  outcome: z.enum(SHARED_OUTCOMES),
  flags: z.array(flagSchema).min(1).max(50),
});

export async function POST(request: Request) {
  const input = await readJson(request, body);
  if (!input) return reply(400, { error: "invalid" });
  try {
    const status = await shareResult(input.token, input);
    if (status === null) return reply(404, { error: "not_found" });
    if (status === "invalid") return reply(400, { error: "invalid" });
    return reply(status === "shared" ? 201 : 200, { status });
  } catch (error) {
    return unavailable(error);
  }
}
