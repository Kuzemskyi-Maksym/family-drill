import type { Metadata } from "next";
import { Drill } from "@/components/drill";

export const metadata: Metadata = { title: "Practice call – Family Drill" };

export default function DemoPage() {
  return <Drill />;
}
