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

Open http://localhost:3000/demo. It needs no database. Links need the variables in `.env.example`.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium   # first time only
npm run e2e
```

Tests run the real migrations in PGlite, a Postgres that lives in memory. They never use `.env.local`. Stop any server on port 3000 before `npm run e2e`.

## Review the dialogue

```bash
npm run -s dialogue > dialogue.md
```

After reading every line, set `reviewed.en` and `reviewed.uk` to `true` in the scenario file. A Vercel production build fails until then. Preview builds only show a warning.

## Record the caller audio

The recordings are in git, so you only need this after changing a caller line, a stress mark or a voice setting. Tests fail until the changed lines are recorded again.

It needs `ffmpeg` on the path, and Piper in `~/piper-tts` (or the folder named in `PIPER_HOME`):

```bash
python -m venv ~/piper-tts/venv
~/piper-tts/venv/bin/python -m pip install piper-tts==1.9.2   # Windows: venv/Scripts/python.exe
mkdir ~/piper-tts/voices
```

Download the `.onnx` and `.onnx.json` files of both voices listed in [CREDITS.md](CREDITS.md) into `~/piper-tts/voices`, then run:

```bash
npm run audio
```

- `content/pronunciation.json` holds the Ukrainian lines with stress marks. Captions never use it.
- `lib/speech.ts` holds the voice and pace settings.
- `content/audio-manifest.json` is written by the script. Don't edit it.

## Before you publish

**Required: limit new links per IP address.** The app only has a backup limit for the whole site (`MAX_NEW_LINKS_PER_HOUR`, 200 by default). Without this rule, one person can use it up and block new links for everyone. Do this before you share the site's address.

1. In the Vercel project, open **Firewall → Configure → New Rule**.
2. If: **Request Path** equals `/api/drills`.
3. Then: **Rate Limit**, fixed window, 600 seconds, 20 requests, key **IP Address**. When exceeded: respond with 429.
4. Save the rule and **publish** the changes.
5. Check it from a terminal. An empty request is counted but creates no link, so you should see `400` twenty times, then `429`:

```bash
for i in $(seq 21); do curl -s -o /dev/null -w "%{http_code}\n" -X POST -H "Content-Type: application/json" -d "{}" https://YOUR-SITE/api/drills; done
```

**If you never see `429`, don't publish the address:** the limit is not working.

The Hobby plan allows [one rate limit rule](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting). Voice replies will need a limit too, so this rule must be revised when they are added.

Also set the variables from `.env.example` in the Vercel project settings. Changing one takes effect after a new deployment.

## Status

Working: two scenarios in English and Ukrainian, practice links with optional result sharing, caller audio with a sound switch, button replies, captions, replay and card. The owner approved the dialogue and the audio.

Not built yet: voice replies. Not deployed yet. See [SPEC.md](SPEC.md).
