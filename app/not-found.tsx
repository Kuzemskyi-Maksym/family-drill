import Link from "next/link";
import { copy } from "@/lib/copy";

export default function NotFound() {
  return (
    <div className="shell">
      <div className="tape"><span>Family Drill</span></div>
      <main className="page">
        <h1>{copy.en.notFoundTitle}</h1>
        <p>{copy.en.notFoundBody}</p>
        <div lang="uk">
          <h2>{copy.uk.notFoundTitle}</h2>
          <p>{copy.uk.notFoundBody}</p>
        </div>
        <Link className="btn btn-main" href="/">Family Drill</Link>
      </main>
    </div>
  );
}
