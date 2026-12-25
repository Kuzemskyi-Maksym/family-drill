// Prints every line and reply side by side for owner review: npm run -s dialogue > dialogue.md
import { scenarios } from "../lib/scenarios";

for (const s of scenarios) {
  console.log(`# ${s.title.uk} / ${s.title.en}\n`);
  for (const n of s.nodes) {
    if (n.kind !== "line") continue;
    console.log(`## ${n.id}\n\n**${n.text.uk}**\n\n**${n.text.en}**\n`);
    console.log("| Намір | Українська | English | Далі |\n|---|---|---|---|");
    for (const r of n.replies) console.log(`| ${r.intent} | ${r.uk} | ${r.en} | ${n.next[r.intent]} |`);
    console.log();
  }
}
