import { copy } from "@/lib/copy";
import type { Locale } from "@/lib/scenario";
import { scenarios } from "@/lib/scenarios";

export function ScenarioPicker({ locale, value, onChange }: { locale: Locale; value: string; onChange: (id: string) => void }) {
  return (
    <fieldset>
      <legend>{copy[locale].choose}</legend>
      {scenarios.map((s) => (
        <label key={s.id} className="option">
          <input type="radio" name="scenario" checked={s.id === value} onChange={() => onChange(s.id)} />
          <span>
            <strong>{s.title[locale]}</strong>
            <br />
            {s.summary[locale]}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
