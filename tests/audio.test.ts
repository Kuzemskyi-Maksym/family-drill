import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "@/content/audio-manifest.json";
import pronunciation from "@/content/pronunciation.json";
import { LOCALES } from "@/lib/scenario";
import { scenarios } from "@/lib/scenarios";
import { getHint, getRecordings, LINE_LENGTH_SCALE, removeStress, sha256, toSpokenText, VOICES, type AudioManifest } from "@/lib/speech";

const recordings = getRecordings();
const files: AudioManifest["files"] = manifest.files;
const lines = scenarios.flatMap((s) => s.nodes.flatMap((n) => (n.kind === "line" ? [{ s, n }] : [])));

it("expects a recording of every caller line in both languages", () => {
  expect(recordings).toHaveLength(lines.length * LOCALES.length);
});

it("has no missing or leftover audio files", () => {
  const onDisk = readdirSync("public/audio", { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => `${f.parentPath}/${f.name}`.replaceAll("\\", "/").replace(/^public/, ""));
  const expected = recordings.map((r) => r.path).sort();
  expect(onDisk.sort()).toEqual(expected);
  expect(Object.keys(files).sort()).toEqual(expected);
});

// A failure here means a line, a stress mark or the voice changed after recording. Run: npm run audio
it.each(recordings)("$path is an MP3 of the current text and voice", ({ path, input, voice }) => {
  const mp3 = readFileSync(`public${path}`);
  const isMp3 = mp3.subarray(0, 3).toString("latin1") === "ID3" || (mp3[0] === 0xff && (mp3[1] & 0xe0) === 0xe0);
  expect(isMp3).toBe(true);
  expect(mp3.length).toBeGreaterThan(10_000);
  expect(files[path].input).toBe(input);
  expect(files[path].lengthScale).toBe(voice.lengthScale);
  expect(files[path].audio).toBe(sha256(mp3));
});

it("records the voice settings and keeps a calm pace", () => {
  expect(manifest.voices).toEqual(VOICES);
  for (const locale of LOCALES) {
    const mine = recordings.filter((r) => r.locale === locale);
    const words = mine.reduce((sum, r) => sum + r.caption.split(/\s+/).length, 0);
    const seconds = mine.reduce((sum, r) => sum + files[r.path].seconds, 0);
    const pace = (words / seconds) * 60;
    expect(pace, locale).toBeGreaterThanOrEqual(110);
    expect(pace, locale).toBeLessThanOrEqual(130);
  }
});

it.each(Object.keys(LINE_LENGTH_SCALE))("slows down %s to 125–135 words a minute", (path) => {
  const line = recordings.find((r) => r.path === path)!;
  const pace = (line.caption.split(/\s+/).length / files[path].seconds) * 60;
  expect(pace).toBeGreaterThanOrEqual(125);
  expect(pace).toBeLessThanOrEqual(135);
});

describe("pronunciation hints", () => {
  it.each(lines)("only add stress marks: $s.id $n.id", ({ s, n }) => {
    const hint = getHint("uk", s.id, n.id);
    expect(hint).toBeDefined();
    expect(removeStress(hint!)).toBe(n.text.uk);
    for (const word of hint!.split(/[\s«».,:?!]+/)) {
      const vowels = word.match(/[аеєиіїоуюя]/gi)?.length ?? 0;
      expect(word.match(/\u0301/g)?.length ?? 0, word).toBe(vowels > 1 ? 1 : 0);
      expect(word, word).not.toMatch(/(^|[^аеєиіїоуюя])\u0301/i);
    }
  });

  it("have no entries without a caller line", () => {
    const keys = Object.entries(pronunciation).flatMap(([id, nodes]) => Object.keys(nodes).map((n) => `${id}/${n}`));
    expect(keys.sort()).toEqual(lines.map(({ s, n }) => `${s.id}/${n.id}`).sort());
  });
});

describe("text for the voice", () => {
  it("keeps apostrophes, turns en dashes into em dashes and drops quotation marks", () => {
    expect(toSpokenText("uk", "П’ять – «Об'єкт» — „так“")).toBe("п'ять — об'єкт — так");
    expect(toSpokenText("en", "We’ve – “won't” — ok")).toBe("We've — won't — ok");
  });

  it.each([
    ["uk", "Bank"],
    ["uk", "Так…"],
    ["uk", "Код 5"],
    ["uk", "ы"],
    ["en", "Код"],
    ["en", "Ready…"],
    ["en", "£5"],
  ] as const)("stops on a character the %s voice cannot read: %s", (locale, text) => {
    expect(() => toSpokenText(locale, text)).toThrow(/cannot read/);
  });
});
