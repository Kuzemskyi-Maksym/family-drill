import "server-only";
import type { z } from "zod";

const MAX_BODY = 2_000;

export function reply(status: number, body: object): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Returns null for anything that is not small, valid JSON of the expected shape. */
export async function readJson<T>(request: Request, schema: z.ZodType<T>): Promise<T | null> {
  // Browsers cannot send this type across sites without asking first, which this server never allows.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return null;
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try {
    return schema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

/** Logs the reason without the request, because requests carry tokens. */
export function unavailable(error: unknown): Response {
  console.error(error instanceof Error ? error.message : "Unknown error");
  return reply(503, { error: "unavailable" });
}
