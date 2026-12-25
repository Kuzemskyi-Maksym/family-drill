# Family Drill

A practice scam call for people you care about, and a plan for the real one.

The participant always knows it's practice. A pretend caller applies pressure, the participant replies or hangs up, and a replay shows each warning sign. The family finishes with a printable card of phone rules.

**The app never generates scam dialogue.** Every caller line lives in `content/scenarios` and needs human approval before a production release.

## Run it

Requires Node.js 22.

```bash
npm install
npm run dev
```

Open http://localhost:3000/demo.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium   # first time only
npm run e2e
```

## Review the dialogue

```bash
npm run -s dialogue > dialogue.md
```

After reading every line, set `reviewed.en` and `reviewed.uk` to `true` in the scenario file. A Vercel production build fails until then. Preview builds only show a warning.

## Status

Working: two scenarios in English and Ukrainian, button replies, captions, replay and card.

Not built yet: caller audio, voice replies, invitation links and result sharing. See [SPEC.md](SPEC.md).
