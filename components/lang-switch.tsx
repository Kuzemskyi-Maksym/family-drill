import type { Locale } from "@/lib/scenario";

export function LangSwitch({ locale, onChange }: { locale: Locale; onChange: (locale: Locale) => void }) {
  return (
    <div className="langs" role="group" aria-label="Language / Мова">
      {(["en", "uk"] as const).map((l) => (
        <button key={l} lang={l} className="lang" aria-pressed={locale === l} onClick={() => onChange(l)}>
          {l === "en" ? "English" : "Українська"}
        </button>
      ))}
    </div>
  );
}
