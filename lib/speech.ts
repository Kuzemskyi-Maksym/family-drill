// Prepares caller lines for the synthetic voice. Used by scripts and tests, never by the app itself.
import { createHash } from "node:crypto";
import pronunciation from "@/content/pronunciation.json";
import { audioPath } from "./audio";
import { LOCALES, type Locale } from "./scenario";
import { scenarios } from "./scenarios";

/** Everything here is part of each recording's hash, so any change means recording again. */
export const VOICES = {
  en: { model: "en_GB-cori-high", speaker: null, speakerId: null, lengthScale: 1.7, noiseScale: 0.667, noiseW: 0.8, sentenceSilence: 0.8 },
  uk: { model: "uk_UA-ukrainian_tts-medium", speaker: "mykyta", speakerId: 1, lengthScale: 0.84, noiseScale: 0.667, noiseW: 0.8, sentenceSilence: 0.5 },
} as const;

/** Lines that sound rushed at the voice's usual pace. A higher length scale is slower. */
export const LINE_LENGTH_SCALE: Record<string, number> = {
  "/audio/en/bank-security/pushback.mp3": 1.77,
  "/audio/en/bank-security/code.mp3": 2.2,
  "/audio/en/bank-security/last-push.mp3": 2.09,
};

const STRESS = "\u0301";

/** Removes stress marks only. The result can be compared with the caption. */
export function removeStress(text: string): string {
  return text.normalize("NFD").replaceAll(STRESS, "").normalize("NFC");
}

// The Ukrainian model reads characters, and its table has no capitals. It skips anything unknown, which would
// swallow sounds. The English model goes through a phonemizer, so its input is limited to plain text instead.
const SUPPORTED: Record<Locale, Set<string>> = {
  en: new Set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ '!,-.:;?—"),
  uk: new Set(" !',-.:;?—абвгґдеєжзиіїйклмнопрстуфхцчшщьюя\u0301\u0306\u0308"),
};

/** Turns a line into text the voice can read in full. Throws rather than let the voice skip a character. */
export function toSpokenText(locale: Locale, text: string): string {
  const plain = text
    .replace(/[’ʼ‘]/g, "'")
    .replace(/[«»“”„"]/g, "")
    .replace(/–/g, "—")
    .replace(/\u00a0/g, " ");
  const spoken = locale === "uk" ? plain.toLowerCase() : plain;
  const unknown = new Set([...spoken.normalize("NFD")].filter((c) => !SUPPORTED[locale].has(c)));
  if (unknown.size) {
    const list = [...unknown].map((c) => `"${c}" (U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")})`);
    throw new Error(`The ${locale} voice cannot read ${list.join(", ")} in: ${text}`);
  }
  return spoken;
}

const hints: Record<string, Record<string, Partial<Record<Locale, string>>>> = pronunciation;

export function getHint(locale: Locale, scenarioId: string, nodeId: string): string | undefined {
  return hints[scenarioId]?.[nodeId]?.[locale];
}

export type VoiceSettings = Omit<(typeof VOICES)[Locale], "lengthScale"> & { lengthScale: number };
export type Recording = { path: string; locale: Locale; caption: string; spoken: string; voice: VoiceSettings; input: string };

/** Every recording the app needs. A hint may add stress marks to a line but never change its words. */
export function getRecordings(): Recording[] {
  return LOCALES.flatMap((locale) =>
    scenarios.flatMap((s) =>
      s.nodes.flatMap((n) => {
        if (n.kind !== "line") return [];
        const caption = n.text[locale];
        const hint = getHint(locale, s.id, n.id);
        if (hint && removeStress(hint) !== caption.normalize("NFC")) {
          throw new Error(`Pronunciation hint differs from the line: ${s.id}/${n.id} (${locale})`);
        }
        const spoken = toSpokenText(locale, hint ?? caption);
        const path = audioPath(locale, s.id, n.id);
        const voice = { ...VOICES[locale], lengthScale: LINE_LENGTH_SCALE[path] ?? VOICES[locale].lengthScale };
        const input = sha256(JSON.stringify({ spoken, voice }));
        return [{ path, locale, caption, spoken, voice, input }];
      }),
    ),
  );
}

export function sha256(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

export type AudioManifest = {
  voices: unknown;
  /** `input` covers the spoken text, stress marks and voice settings, including the line's own `lengthScale`; `audio` covers the MP3 itself. */
  files: Record<string, { input: string; audio: string; lengthScale: number; seconds: number }>;
};
