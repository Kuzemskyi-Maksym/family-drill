"use client";

import { useEffect, useRef, useState } from "react";
import { audioPath } from "@/lib/audio";
import { copy, flagLabels } from "@/lib/copy";
import { buildReplay, startDrill, step, type DrillEvent, type DrillState } from "@/lib/engine";
import { getLine, type Locale, type SharedOutcome } from "@/lib/scenario";
import { scenarios } from "@/lib/scenarios";
import { Card } from "./card";
import { LangSwitch } from "./lang-switch";
import { ResultSummary } from "./result-summary";
import { ScenarioPicker } from "./scenario-picker";

type Phase = "consent" | "ringing" | "call" | "replay" | "card";
type ShareStatus = "idle" | "sending" | "shared" | "already_shared" | "expired" | "unavailable";
type Props = { link?: { token: string; scenarioId: string; locale: Locale } };

/** With `link`, the organiser has chosen the call and the participant may share the result. `/demo` has no link. */
export function Drill({ link }: Props) {
  const [locale, setLocale] = useState<Locale>(link?.locale ?? "en");
  const [scenarioId, setScenarioId] = useState(link?.scenarioId ?? scenarios[0].id);
  const [shareStatus, setShareStatus] = useState<ShareStatus>("idle");
  const [phase, setPhase] = useState<Phase>("consent");
  const scenario = scenarios.find((s) => s.id === scenarioId)!;
  const [drill, setDrill] = useState<DrillState>(() => startDrill(scenario));
  const [soundOn, setSoundOn] = useState(true);
  const [audioFailed, setAudioFailed] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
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

  // A detached audio element keeps playing, so silence it when the page is left.
  useEffect(() => {
    const audio = audioRef.current;
    return () => audio?.pause();
  }, []);

  /** Runs inside a tap or key press, because browsers block sound that starts by itself. */
  function play(nodeId: string) {
    const audio = audioRef.current;
    if (!audio) return;
    setAudioFailed(false);
    audio.src = audioPath(locale, scenario.id, nodeId);
    audio.play().catch((error: unknown) => {
      // AbortError only means the participant moved on before the line had loaded.
      if (!(error instanceof DOMException && error.name === "AbortError")) setAudioFailed(true);
    });
  }

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    setAudioFailed(false);
    if (!next) audioRef.current?.pause();
    else if (phase === "call") play(drill.current);
  }

  function answer() {
    setPhase("call");
    if (soundOn) play(drill.current);
  }

  function begin() {
    setDrill(startDrill(scenario));
    setPhase("ringing");
  }

  function send(event: DrillEvent) {
    const next = step(scenario, drill, event);
    setDrill(next);
    audioRef.current?.pause();
    if (next.outcome) setPhase("replay");
    else if (soundOn) play(next.current);
  }

  const heading = { ref: focusRef, tabIndex: -1 } as const;
  const onCall = phase === "ringing" || phase === "call";

  const replay = buildReplay(scenario, drill);
  const heardFlags = [...new Set(replay.flatMap((l) => l.node.flags))];

  async function share(token: string, outcome: SharedOutcome) {
    setShareStatus("sending");
    try {
      const response = await fetch("/api/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, outcome, flags: heardFlags }),
      });
      if (response.ok) setShareStatus((await response.json()).status);
      else setShareStatus(response.status === 404 ? "expired" : "unavailable");
    } catch {
      setShareStatus("unavailable");
    }
  }

  const soundToggle = (
    <button className="btn btn-quiet btn-sound" onClick={toggleSound}>{soundOn ? t.soundOff : t.soundOn}</button>
  );

  return (
    <div lang={locale} className={onCall ? "shell shell-call" : "shell"}>
      <div className="tape" role="note">
        <span>{onCall ? t.practiceNote : t.practice}</span>
      </div>

      {/* The caption on screen is the text version of this audio. */}
      <audio ref={audioRef} preload="none" onError={() => setAudioFailed(true)} />

      <main className="page">
        {phase === "consent" && (
          <>
            <LangSwitch locale={locale} onChange={setLocale} />
            <h1 {...heading}>{t.consentTitle}</h1>
            <p>{t.consentBody}</p>
            <ul className="points">
              {t.consentPoints.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            {link ? (
              <div className="option">
                <span>
                  <strong>{scenario.title[locale]}</strong>
                  <br />
                  {scenario.summary[locale]}
                </span>
              </div>
            ) : (
              <ScenarioPicker locale={locale} value={scenarioId} onChange={setScenarioId} />
            )}
            <p>{soundOn ? t.soundNoteOn : t.soundNoteOff}</p>
            {soundToggle}
            <button className="btn btn-main" onClick={begin}>{t.start}</button>
          </>
        )}

        {phase === "ringing" && (
          <>
            <div className="ringing">
              <p>{t.ringing}</p>
              <h1 {...heading}>{t.unknown}</h1>
            </div>
            <button className="btn btn-answer" onClick={answer}>{t.answer}</button>
            {soundToggle}
            <button className="btn btn-quiet" onClick={() => send({ type: "stop" })}>{t.stop}</button>
          </>
        )}

        {phase === "call" && (
          <>
            <h1 {...heading} className="line">
              <span className="who">{t.callerSays}</span>
              {getLine(scenario, drill.current).text[locale]}
            </h1>
            <div className="sound">
              {soundOn && <button className="btn btn-quiet btn-sound" onClick={() => play(drill.current)}>{t.listenAgain}</button>}
              {soundToggle}
            </div>
            <p role="status" className={audioFailed ? undefined : "sr-only"}>{audioFailed ? t.audioFailed : ""}</p>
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
                  {replay.map(({ node, firstGoodExit }) => (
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
                {!replay.some((l) => l.firstGoodExit) && <p>{t.tooEarly}</p>}
                {link && drill.outcome && (
                  <section className="share">
                    <h2>{t.shareTitle}</h2>
                    {shareStatus === "shared" || shareStatus === "already_shared" || shareStatus === "expired" ? null : (
                      <>
                        <p>{t.shareBody}</p>
                        <ResultSummary locale={locale} outcome={drill.outcome} flags={heardFlags} />
                        <button
                          className="btn btn-quiet"
                          disabled={shareStatus === "sending"}
                          onClick={() => drill.outcome && drill.outcome !== "stopped" && share(link.token, drill.outcome)}
                        >
                          {t.share}
                        </button>
                      </>
                    )}
                    <p role="status">{shareStatus === "idle" || shareStatus === "sending" ? "" : t.shareStatuses[shareStatus]}</p>
                  </section>
                )}
              </>
            )}
            <button className="btn btn-main" onClick={() => setPhase("card")}>{t.toCard}</button>
            <button className="btn btn-quiet" onClick={() => setPhase("consent")}>{t.again}</button>
          </>
        )}

        {phase === "card" && (
          <>
            <Card locale={locale} headingRef={focusRef} />
            <button className="btn btn-quiet no-print" onClick={() => setPhase("consent")}>{t.again}</button>
          </>
        )}
      </main>
    </div>
  );
}
