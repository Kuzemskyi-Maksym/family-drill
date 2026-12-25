// Production must not ship dialogue that the owner has not read and approved.
import { LOCALES } from "../lib/scenario";
import { scenarios } from "../lib/scenarios";

const pending = scenarios.flatMap((s) => LOCALES.filter((l) => !s.reviewed[l]).map((l) => `${s.id} (${l})`));

if (pending.length) {
  console.warn(`Dialogue waiting for owner review: ${pending.join(", ")}`);
  if (process.env.VERCEL_ENV === "production") process.exit(1);
}
