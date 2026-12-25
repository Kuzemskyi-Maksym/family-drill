import Link from "next/link";
import { copy } from "@/lib/copy";

export default function Home() {
  const t = copy.en;
  return (
    <div className="shell">
      <div className="tape"><span>Family Drill</span></div>
      <main className="page">
        <h1 className="hero">{t.tagline}</h1>
        <p>{t.intro}</p>
        <Link className="btn btn-main" href="/demo">{t.tryIt}</Link>
        <ol className="points">
          {t.how.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ol>
        <p lang="uk">Тренування доступне й українською: мову можна обрати на наступному екрані.</p>
      </main>
    </div>
  );
}
