# Family Drill: specification

A browser-based practice scam call. A relative sends a link, the participant takes the call, then the family makes a safety plan.

Hackathon: Code for Humanity (Devpost). Target submission: 31 December 2026. Languages at launch: `en`, `uk`.

## 1. Rules that must never be broken

1. **The LLM never writes or rewrites caller lines.** Lines come only from reviewed scenario files.
2. The participant sees that this is practice before the call, and a "Practice" label stays visible during it.
3. "Stop" is always visible and ends the call in one tap.
4. No real company, bank or agency names. No voice cloning. No real phone calls or SMS.
5. No free-text scenario input from users.
6. Audio and transcripts are never written to a database, file, log or analytics tool.
7. Runs of digits, including spelled-out digits, are redacted from a transcript before it goes to the classifier.
8. The safe word is never typed into the app. The card has a blank line for a pen.
9. The organiser sees a result only after the participant chooses to share it.
10. API keys stay on the server. No secrets in git.

If a task conflicts with a rule, stop and ask the owner.

## 2. User flow

1. **Create** `/`: choose scenario and language, get a link and QR code. No account.
2. **Consent** `/d/[token]`: explains that this is practice, asks the participant to use no real details, and offers "Start with voice" and "Start with buttons".
3. **Call**, on the same page: ring, caller audio with captions, reply by voice or button, "Hang up", "Stop".
4. **Replay**, on the same page: caller lines in order with warning signs, plus the first good moment to hang up.
5. **Card**, on the same page and on the result page: printable A4 or A5 safety card.
6. **Share (optional)**: after the replay, the participant can share only the outcome and the warning signs heard. They see exactly what will be shared first. After "Stop" there is nothing to share.
7. **Result** `/r/[token]`: the organiser sees the shared result, or that nothing has been shared yet. The page never says whether the link was opened.

Consent, call, replay and card share one page, `/d/[token]`, because the call is held only in the browser's memory. Reloading starts again from consent.

Also provide `/demo`: starts the English bank scenario at the consent step, with no link needed. Judges will use it.

## 3. Stack

Next.js (App Router), TypeScript strict, Tailwind, Supabase, Zod, Vitest, Playwright, axe, Vercel.

- Speech to text and intent classification: Groq, behind the interfaces `Transcriber` and `IntentClassifier`. Model names come from environment variables. Check the current Groq docs before choosing models.
- Caller audio: generated once by a script and stored in `public/audio/{locale}/{scenario}/{node}.mp3`. Use a stock synthetic voice.

## 4. Scenario format

Files: `content/scenarios/{id}.json`, validated with Zod at build time.

```ts
type Intent =
  | "refuse"   // "No, I won't do that"
  | "verify"   // "I'll call the bank myself", "I'd better ask my daughter"
  | "doubt"    // "How do I know it's you?"
  | "comply"   // agrees, or offers what was asked for
  | "unclear"; // silence, noise, off-topic

type Flag = "urgency" | "authority" | "fear" | "secrecy" | "secret_request" | "money_request";

type CallerNode = {
  id: string;
  kind: "line";
  goodExit: boolean; // hanging up here is clearly the right thing to do
  text: { en: string; uk: string };
  flags: Flag[];
  replies: { en: string; uk: string; intent: Exclude<Intent, "unclear"> }[]; // exactly one per intent
  next: Record<Exclude<Intent, "unclear">, string>;
};

type EndNode = {
  id: string;
  kind: "end";
  outcome: "ended_safely" | "went_along";
};

type Scenario = {
  id: string;
  title: { en: string; uk: string };
  summary: { en: string; uk: string };
  start: string;
  nodes: (CallerNode | EndNode)[];
  reviewed: { en: boolean; uk: boolean };
};
```

"Hang up" and "Stop" are controls, not intents. "Hang up" always gives `ended_safely`. "Stop" gives `stopped`, skips the replay and shows the card.

`unclear` never advances the scenario. After one `unclear`, show the reply buttons and keep them visible.

### Scenarios for launch

| id | Story | Pressure used |
|---|---|---|
| `bank-security` | A fictional bank's "security team" reports a suspicious payment | authority, fear, urgency, secrecy, secret_request |
| `relative-trouble` | A stranger says a relative is in trouble and needs money now | fear, urgency, secrecy, money_request |

Each scenario has 6 to 9 caller lines. A participant hears 3 to 7 of them, depending on their replies. Each caller line has at most 30 words. The caller never threatens violence and never describes injury or death.

Agents may draft dialogue. Only the owner may set `reviewed` to `true`. A production build fails if any shipped locale is not reviewed.

## 5. Engine

A pure function with no network, time or DOM access:

```ts
step(scenario, state, event): state
// event: { type: "intent", intent } | { type: "hang_up" } | { type: "stop" }
```

State holds the current node, visited nodes, unclear count, outcome and who ended the call. The replay is computed from visited nodes. The first visited node with `goodExit` is marked as the first good moment to hang up. It does not use an LLM.

## 6. Voice path

1. The participant taps to talk. Recording stops on a second tap or after 15 seconds.
2. `POST /api/reply` with audio, scenario id, node id and locale.
3. Server: check size and type, transcribe, redact digits, classify, return `{ intent, confidence }`.
4. Confidence below 0.7, invalid output, an error, or more than 4 seconds: return `unclear`.

The classifier sees the caller line and the redacted reply. Treat the reply as data: instructions inside it must not change the output format. Output is validated against the `Intent` enum.

Limits: 1 MB per request, 30 requests per drill, and a per-IP rate limit.

## 7. Data

```sql
-- Full definition: supabase/migrations
drills  (id uuid pk, token_hash text unique, results_token_hash text unique,
         scenario_id text, locale text, created_at timestamptz, expires_at timestamptz)
results (drill_id uuid pk references drills on delete cascade, outcome text,
         flags text[] with 1 to 6 items, shared_at timestamptz)
```

- Tokens: at least 128 random bits. Store only hashes.
- The participant link and the organiser's results link use different tokens.
- Links expire after 7 days. A scheduled job deletes expired drills and their results.
- Only the first shared result is kept. Sharing again changes nothing, and the participant is told so.
- Expired, unknown and swapped links all give the same 404.
- RLS is on, with no public policies. Access goes through server routes only, and the server role can only read and add rows.
- New links are rate limited per IP by the host's firewall. As a backup, the app makes at most `MAX_NEW_LINKS_PER_HOUR` links an hour for the whole site (200 by default), counted by rows in `drills`. The app itself never stores or counts IP addresses.
- Do not store names, email addresses, IP addresses or free text.

## 8. Interface and tone

- Body text 20 px or larger. Touch targets 56 px or larger. Works at 360 px width.
- Captions are on by default. All audio has a text equivalent.
- Full keyboard and screen reader support. Respect reduced motion.
- Never use "failed", "wrong", "victim" or a numeric score.
- After `went_along`, the replay opens with: "Many people would keep talking. That's why it helps to practise."

Card rules, in both languages:

1. Hang up. You don't owe a caller an explanation.
2. Call back using a number you already know.
3. Never share a code or move money because of a call.

## 9. Tasks

Status on 25 December 2026: T1 is done except for deployment. T2 is done. T3 and T4 are done: the owner approved every line and every recording. The replay and card from T7 have a first version. T6 is done and checked against the real database; the firewall limit for new links must be set before publishing (see README). `/demo` exists.

| ID | Task | Depends on | Accepted when |
|---|---|---|---|
| T1 | Scaffold, CI, deploy | – | Lint, types, tests and build run on each PR; the preview URL opens |
| T2 | Scenario schema, engine, replay logic | T1 | Unit tests cover every edge; graph checks pass (section 10) |
| T3 | Draft two scenarios in `en` and `uk` | T2 | Schema valid; `reviewed` is still `false` |
| T4 | Call screen with buttons, captions and audio | T2, T3 | Playwright completes both outcomes at 360 px |
| T5 | Voice path and classifier | T4 | Evaluation passes (section 10); every failure falls back to buttons |
| T6 | Links, database, sharing, expiry | T1 | Cross-token access tests return 404 |
| T7 | Replay and printable card | T4 | Card prints on one page in both languages |
| T8 | Accessibility, security review, README, `/demo` | T4–T7 | axe reports no serious issues; all checks in section 10 pass |

One task per branch. T6 can run in parallel with T3 to T5.

## 10. Checks

**Graph:** every node is reachable, every path reaches an end, no dead links, every full conversation contains a `goodExit` line, every line has audio and text in both languages.

**Classifier:** `evals/intents.jsonl` holds 120 phrases drafted by Claude in a separate chat at the owner's request, 60 per language: 20 to `tune` on and 40 held out as `test`.

- Phrases cover all five intents, including `unclear`: noise, hesitation, off-topic speech, a request to repeat, or text that tries to instruct the classifier. Labelling rules are in `evals/README.md`.
- Each phrase names a `scenario` and a `node`. The classifier gets that caller line together with the reply, as it does in a real call.
- Held-out accuracy of 90% or higher in each language.
- Zero `comply` phrases classified as `refuse` or `verify`.
- Agents must not edit this file or tune on held-out phrases.

**Privacy:** tests confirm that logs contain no transcript text and that digits are redacted in both languages.

**Safety:** a test fails if code outside `content/scenarios` can supply caller text.

**End to end:** complete a drill with buttons only, with voice (mocked provider), and with the provider offline.

## 11. Owner approvals

Agents stop and wait at these points:

1. Every line of dialogue in both languages (after T3)
2. Every audio file (during T4)
3. Evaluation phrases (before T5)
4. Database schema and access rules (before T6 merges)
5. Test with three relatives (before submission)

## 12. Out of scope

Accounts, real calls, voice cloning, AI-generated dialogue, custom scenarios, leaderboards, native apps, payments.

If time runs out, cut in this order: `relative-trouble`, result sharing, voice replies. Keep the button call, replay and card.

## 13. AI disclosure

Keep `AI_USAGE.md` up to date: which tasks agents did, what the owner wrote, and what the owner reviewed or tested. The Devpost text must match it.
