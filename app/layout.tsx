import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Family Drill",
  description: "A practice scam call for people you care about, and a plan for the real one.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
