import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Drill } from "@/components/drill";
import { findDrill } from "@/lib/server/drills";

export const metadata: Metadata = { title: "Practice call – Family Drill", robots: { index: false, follow: false } };

async function LinkedDrill({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const drill = await findDrill(token);
  if (!drill) notFound();
  return <Drill link={{ token, ...drill }} />;
}

export default function DrillPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<div className="shell"><div className="tape"><span>Family Drill</span></div></div>}>
      <LinkedDrill params={params} />
    </Suspense>
  );
}
