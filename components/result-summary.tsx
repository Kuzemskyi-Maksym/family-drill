import { copy, flagLabels } from "@/lib/copy";
import type { Flag, Locale, SharedOutcome } from "@/lib/scenario";

/** Shown to the participant before sharing and to the organiser after, so both see the same thing. */
export function ResultSummary({ locale, outcome, flags }: { locale: Locale; outcome: SharedOutcome; flags: Flag[] }) {
  const t = copy[locale];
  return (
    <div className="summary">
      <p><strong>{t.outcomes[outcome]}</strong></p>
      <p>{t.flagsHeard}</p>
      <ul className="flags">
        {flags.map((f) => (
          <li key={f}>{flagLabels[locale][f]}</li>
        ))}
      </ul>
    </div>
  );
}
