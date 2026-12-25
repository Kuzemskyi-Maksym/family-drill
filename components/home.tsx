"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { encode } from "uqr";
import { copy } from "@/lib/copy";
import type { Locale } from "@/lib/scenario";
import { scenarios } from "@/lib/scenarios";
import { LangSwitch } from "./lang-switch";
import { ScenarioPicker } from "./scenario-picker";

type Links = { participant: string; results: string };

/** Drawn in the browser, so the link is never sent to another service. */
function QrCode({ text, label }: { text: string; label: string }) {
  const { data, size } = encode(text, { ecc: "M", border: 4 });
  const path = data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
  return (
    <svg className="qr" role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

function CopyButton({ text, label, done, manual, main }: { text: string; label: string; done: string; manual: string; main?: boolean }) {
  const [status, setStatus] = useState("");
  async function copyText() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(done);
    } catch {
      setStatus(manual);
    }
  }
  return (
    <>
      <button className={main ? "btn btn-main" : "btn btn-quiet"} onClick={copyText}>{label}</button>
      <p role="status" className={status ? undefined : "sr-only"}>{status}</p>
    </>
  );
}

export function Home() {
  const [locale, setLocale] = useState<Locale>("en");
  const [scenarioId, setScenarioId] = useState(scenarios[0].id);
  const [links, setLinks] = useState<Links | null>(null);
  const [status, setStatus] = useState<"idle" | "sending" | "unavailable" | "limited">("idle");
  const linksHeading = useRef<HTMLHeadingElement>(null);
  const t = copy[locale];

  useEffect(() => {
    if (links) linksHeading.current?.focus();
  }, [links]);

  async function create() {
    setStatus("sending");
    try {
      const response = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenarioId, locale }),
      });
      // Sent by the app's own limit or by the host's firewall.
      if (response.status === 429) return setStatus("limited");
      if (!response.ok) throw new Error("unavailable");
      const { participantPath, resultsPath } = await response.json();
      setLinks({ participant: location.origin + participantPath, results: location.origin + resultsPath });
      setStatus("idle");
    } catch {
      setStatus("unavailable");
    }
  }

  return (
    <div lang={locale} className="shell">
      <div className="tape"><span>Family Drill</span></div>
      <main className="page">
        {links ? (
          <>
            <h1 ref={linksHeading} tabIndex={-1}>{t.sendTitle}</h1>
            <p>{t.sendBody}</p>
            <QrCode text={links.participant} label={t.qrLabel} />
            <p className="link" data-testid="participant-link">{links.participant}</p>
            <CopyButton main text={links.participant} label={t.copyLink} done={t.copied} manual={t.copyManually} />
            <section className="private">
              <h2>{t.privateTitle}</h2>
              <p>{t.privateBody}</p>
              <p className="link" data-testid="results-link">{links.results}</p>
              <CopyButton text={links.results} label={t.copyPrivate} done={t.copied} manual={t.copyManually} />
            </section>
            <button className="btn btn-quiet" onClick={() => setLinks(null)}>{t.createAnother}</button>
          </>
        ) : (
          <>
            <LangSwitch locale={locale} onChange={setLocale} />
            <h1 className="hero">{t.tagline}</h1>
            <p>{t.intro}</p>
            <Link className="btn btn-quiet" href="/demo">{t.tryIt}</Link>
            <h2>{t.createTitle}</h2>
            <p>{t.createBody}</p>
            <ScenarioPicker locale={locale} value={scenarioId} onChange={setScenarioId} />
            <button className="btn btn-main" disabled={status === "sending"} onClick={create}>{t.create}</button>
            <p role="status" className={status === "unavailable" || status === "limited" ? undefined : "sr-only"}>
              {status === "unavailable" ? t.createUnavailable : status === "limited" ? t.createLimited : ""}
            </p>
            {status === "limited" && <Link className="btn btn-quiet" href="/demo">{t.openDemo}</Link>}
          </>
        )}
      </main>
    </div>
  );
}
