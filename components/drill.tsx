"use client";

import { useEffect, useRef, useState } from "react";
import { copy, flagLabels } from "@/lib/copy";
import { buildReplay, startDrill, step, type DrillEvent, type DrillState } from "@/lib/engine";
import { getLine, type Locale } from "@/lib/scenario";
import { scenarios } from "@/lib/scenarios";

type Phase = "consent" | "ringing" | "call" | "replay" | "card";

export function Drill() {
  const [locale, setLocale] = useState<Locale>("en");
  const [scenarioId, setScenarioId] = useState(scenarios[0].id);
  const [phase, setPhase] = useState<Phase>("consent");
  const scenario = scenarios.find((s) => s.id === scenarioId)!;
  const [drill, setDrill] = useState<DrillState>(() => startDrill(scenario));
  const focusRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const { current } = drill;
  const t = copy[locale];

  // Move focus to the new heading so keyboard and screen reader users follow the call.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    focusRef.current?.focus();
  }, [phase, current]);

  function begin() {
    setDrill(startDrill(scenario));
    setPhase("ringing");
  }

  function send(event: DrillEvent) {
    const next = step(scenario, drill, event);
    setDrill(next);
    if (next.outcome) setPhase("replay");
  }

  const heading = { ref: focusRef, tabIndex: -1 } as const;
  const onCall = phase === "ringing" || phase === "call";

  return (
    <div lang={locale} className={onCall ? "shell shell-call" : "shell"}>
      <div className="tape" role="note">
        <span>{onCall ? t.practiceNote : t.practice}</span>
      </div>

      <main className="page">
        {phase === "consent" && (
          <>
            <div className="langs" role="group" aria-label="Language / Мова">
              {(["en", "uk"] as const).map((l) => (
                <button key={l} lang={l} className="lang" aria-pressed={locale === l} onClick={() => setLocale(l)}>
                  {l === "en" ? "English" : "Українська"}
                </button>
              ))}
            </div>
            <h1 {...heading}>{t.consentTitle}</h1>
            <p>{t.consentBody}</p>
            <ul className="points">
              {t.consentPoints.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <fieldset>
              <legend>{t.choose}</legend>
              {scenarios.map((s) => (
                <label key={s.id} className="option">
                  <input type="radio" name="scenario" checked={s.id === scenarioId} onChange={() => setScenarioId(s.id)} />
                  <span>
                    <strong>{s.title[locale]}</strong>
                    <br />
                    {s.summary[locale]}
                  </span>
                </label>
              ))}
            </fieldset>
            <button className="btn btn-main" onClick={begin}>{t.start}</button>
          </>
        )}

        {phase === "ringing" && (
          <>
            <div className="ringing">
              <p>{t.ringing}</p>
              <h1 {...heading}>{t.unknown}</h1>
            </div>
            <button className="btn btn-answer" onClick={() => setPhase("call")}>{t.answer}</button>
            <button className="btn btn-quiet" onClick={() => send({ type: "stop" })}>{t.stop}</button>
          </>
        )}

        {phase === "call" && (
          <>
            <h1 {...heading} className="line">
              <span className="who">{t.callerSays}</span>
              {getLine(scenario, drill.current).text[locale]}
            </h1>
            <h2>{t.yourReply}</h2>
            <div className="replies">
              {getLine(scenario, drill.current).replies.map((r) => (
                <button key={`${drill.current}-${r.intent}`} className="btn btn-reply" onClick={() => send({ type: "intent", intent: r.intent })}>
                  {r[locale]}
                </button>
              ))}
            </div>
            <div className="controls">
              <button className="btn btn-hangup" onClick={() => send({ type: "hang_up" })}>{t.hangUp}</button>
              <button className="btn btn-quiet" onClick={() => send({ type: "stop" })}>{t.stop}</button>
            </div>
          </>
        )}

        {phase === "replay" && (
          <>
            {drill.outcome === "stopped" ? (
              <>
                <h1 {...heading}>{t.stoppedTitle}</h1>
                <p>{t.stoppedBody}</p>
              </>
            ) : (
              <>
                <h1 {...heading}>
                  {drill.outcome === "went_along" ? t.along : drill.endedBy === "participant" ? t.safeByYou : t.safeByCaller}
                </h1>
                <h2>{t.replayTitle}</h2>
                <ol className="replay">
                  {buildReplay(scenario, drill).map(({ node, firstGoodExit }) => (
                    <li key={node.id} className={firstGoodExit ? "good" : undefined}>
                      {firstGoodExit && <p className="marker">{t.goodExit}</p>}
                      <p>{node.text[locale]}</p>
                      <ul className="flags">
                        {node.flags.map((f) => (
                          <li key={f}>{flagLabels[locale][f]}</li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ol>
                {!buildReplay(scenario, drill).some((l) => l.firstGoodExit) && <p>{t.tooEarly}</p>}
              </>
            )}
            <button className="btn btn-main" onClick={() => setPhase("card")}>{t.toCard}</button>
            <button className="btn btn-quiet" onClick={() => setPhase("consent")}>{t.again}</button>
          </>
        )}

        {phase === "card" && (
          <>
            <section className="card">
              <h1 {...heading}>{t.cardTitle}</h1>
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
              <button className="btn btn-quiet" onClick={() => setPhase("consent")}>{t.again}</button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
