import type { Ref } from "react";
import { copy } from "@/lib/copy";
import type { Locale } from "@/lib/scenario";

/** The printable safety card. The blanks are for a pen: the app never asks for a safe word. */
export function Card({ locale, headingRef }: { locale: Locale; headingRef: Ref<HTMLHeadingElement> }) {
  const t = copy[locale];
  return (
    <>
      <section className="card">
        <h1 ref={headingRef} tabIndex={-1}>{t.cardTitle}</h1>
        <ol>
          {t.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
        <p className="blank">{t.safeWord}</p>
        <p className="blank">{t.trusted}</p>
      </section>
      <div className="no-print">
        <p>{t.penNote}</p>
        <button className="btn btn-main" onClick={() => window.print()}>{t.print}</button>
      </div>
    </>
  );
}
