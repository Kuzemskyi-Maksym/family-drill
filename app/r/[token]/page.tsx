import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ResultView } from "@/components/result-view";
import { findResult } from "@/lib/server/drills";

export const metadata: Metadata = { title: "Practice result – Family Drill", robots: { index: false, follow: false } };

async function Result({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await findResult(token);
  if (!found) notFound();
  return <ResultView initialLocale={found.locale} result={found.result} />;
}

export default function ResultPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<div className="shell"><div className="tape"><span>Family Drill</span></div></div>}>
      <Result params={params} />
    </Suspense>
  );
}
