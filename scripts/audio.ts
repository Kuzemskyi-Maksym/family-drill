// Records caller lines with a synthetic voice: npm run audio
// Only lines whose text, stress marks or voice settings changed are recorded again. See README for setup.
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { getRecordings, sha256, VOICES, type AudioManifest } from "../lib/speech";
import { LOCALES } from "../lib/scenario";

const MANIFEST = "content/audio-manifest.json";
const home = process.env.PIPER_HOME ?? join(homedir(), "piper-tts");
const python = join(home, "venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");

function synthesize(jobs: { text: string; voice: unknown; out: string }[]): Promise<number[]> {
  return new Promise((resolve, reject) => {
    const child = spawn(python, ["-X", "utf8", "scripts/synthesize.py", join(home, "voices")], { stdio: ["pipe", "pipe", "inherit"] });
    let out = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => (out += chunk));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(JSON.parse(out)) : reject(new Error("Speech synthesis stopped. No audio was changed."))));
    child.stdin.on("error", () => {}); // the exit code already reports the problem
    child.stdin.end(JSON.stringify(jobs));
  });
}

const old: AudioManifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : { voices: {}, files: {} };
const recordings = getRecordings();
const isCurrent = (path: string, input: string) => {
  const entry = old.files[path];
  const file = join("public", path);
  return entry?.input === input && existsSync(file) && sha256(readFileSync(file)) === entry.audio;
};
const stale = recordings.filter((r) => !isCurrent(r.path, r.input));

async function main() {
  const tmp = mkdtempSync(join(tmpdir(), "caller-audio-"));
  try {
    const made = new Map<string, { audio: string; seconds: number }>();
    if (stale.length) {
      const jobs = stale.map((r, i) => ({ text: r.spoken, voice: r.voice, out: join(tmp, `${i}.mp3`) }));
      // One process per voice, so both languages record at the same time.
      const seconds: number[] = [];
      await Promise.all(
        LOCALES.map(async (locale) => {
          const indexes = stale.flatMap((r, i) => (r.locale === locale ? [i] : []));
          if (!indexes.length) return;
          const lengths = await synthesize(indexes.map((i) => jobs[i]));
          indexes.forEach((index, i) => (seconds[index] = lengths[i]));
        }),
      );
      stale.forEach((r, i) => {
        const file = join("public", r.path);
        mkdirSync(dirname(file), { recursive: true });
        copyFileSync(jobs[i].out, file);
        made.set(r.path, { audio: sha256(readFileSync(file)), seconds: seconds[i] });
      });
    }
    const files: AudioManifest["files"] = {};
    for (const r of recordings) {
      const { audio, seconds } = made.get(r.path) ?? old.files[r.path];
      files[r.path] = { input: r.input, audio, lengthScale: r.voice.lengthScale, seconds };
    }
    writeFileSync(MANIFEST, JSON.stringify({ voices: VOICES, files }, null, 2) + "\n");
    console.log(`Recorded ${stale.length} of ${recordings.length} lines.`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
