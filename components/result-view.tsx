"use client";

import { useEffect, useRef, useState } from "react";
import { copy } from "@/lib/copy";
import type { Flag, Locale, SharedOutcome } from "@/lib/scenario";
import { Card } from "./card";
import { LangSwitch } from "./lang-switch";
import { ResultSummary } from "./result-summary";

type Props = { initialLocale: Locale; result: { outcome: SharedOutcome; flags: Flag[] } | null };

export function ResultView({ initialLocale, result }: Props) {
  const [locale, setLocale] = useState(initialLocale);
  const [showCard, setShowCard] = useState(false);
  const cardHeading = useRef<HTMLHeadingElement>(null);
  const t = copy[locale];

  useEffect(() => {
    if (showCard) cardHeading.current?.focus();
  }, [showCard]);

  return (
    <div lang={locale} className="shell">
      <div className="tape" role="note"><span>{t.practice}</span></div>
      <main className="page">
        {showCard ? (
          <Card locale={locale} headingRef={cardHeading} />
        ) : (
          <>
            <LangSwitch locale={locale} onChange={setLocale} />
            {result ? (
              <>
                <h1>{t.resultTitles[result.outcome]}</h1>
                <p>{t.resultIntros[result.outcome]}</p>
                <ResultSummary locale={locale} {...result} />
                <h2>{t.nextStepTitle}</h2>
                <p>{t.nextSteps[result.outcome]}</p>
              </>
            ) : (
              <>
                <h1>{t.pendingTitle}</h1>
                <p>{t.pendingBody}</p>
              </>
            )}
            <button className={result ? "btn btn-main" : "btn btn-quiet"} onClick={() => setShowCard(true)}>{t.toCard}</button>
          </>
        )}
      </main>
    </div>
  );
}
