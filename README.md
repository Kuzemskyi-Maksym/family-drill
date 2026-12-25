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

## Status

Working: two scenarios in English and Ukrainian, practice links with optional result sharing (local database only so far), caller audio with a sound switch, button replies, captions, replay and card. The dialogue and the audio still need owner approval.

Not built yet: voice replies. The real database is not connected yet. See [SPEC.md](SPEC.md).
