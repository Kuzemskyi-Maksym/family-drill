import type { Locale } from "./scenario";

/** Where a caller line's recording is served from. Files live in `public`. */
export function audioPath(locale: Locale, scenarioId: string, nodeId: string): string {
  return `/audio/${locale}/${scenarioId}/${nodeId}.mp3`;
}
