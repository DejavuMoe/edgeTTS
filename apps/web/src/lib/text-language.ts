import type { VoiceDto } from "@edgetts/shared";

/**
 * The language a text is written in, as far as its script can tell: only scripts that belong
 * to one language, or to one family of voices, are named. Latin, Cyrillic, Arabic and
 * Devanagari are shared by many languages, so text in them is never guessed at.
 */
export interface TextLanguage {
  /** The language the text reads as, a BCP 47 primary subtag such as "ja". */
  readonly language: string;
  /** Voice languages that read it, the usual one first: Chinese is also read by Cantonese. */
  readonly voiceLanguages: readonly string[];
}

interface ScriptRule {
  readonly pattern: RegExp;
  readonly language: string;
  readonly voiceLanguages: readonly string[];
}

/** Scripts that name their language. Han and kana are counted apart, then decided together. */
const SCRIPT_RULES: readonly ScriptRule[] = [
  { pattern: /\p{Script=Hangul}/u, language: "ko", voiceLanguages: ["ko"] },
  { pattern: /\p{Script=Thai}/u, language: "th", voiceLanguages: ["th"] },
  { pattern: /\p{Script=Hebrew}/u, language: "he", voiceLanguages: ["he"] },
  { pattern: /\p{Script=Greek}/u, language: "el", voiceLanguages: ["el"] },
  { pattern: /\p{Script=Georgian}/u, language: "ka", voiceLanguages: ["ka"] },
  { pattern: /\p{Script=Armenian}/u, language: "hy", voiceLanguages: ["hy"] },
  { pattern: /\p{Script=Khmer}/u, language: "km", voiceLanguages: ["km"] },
  { pattern: /\p{Script=Lao}/u, language: "lo", voiceLanguages: ["lo"] },
  { pattern: /\p{Script=Myanmar}/u, language: "my", voiceLanguages: ["my"] },
  { pattern: /\p{Script=Sinhala}/u, language: "si", voiceLanguages: ["si"] },
  { pattern: /\p{Script=Ethiopic}/u, language: "am", voiceLanguages: ["am"] },
  { pattern: /\p{Script=Bengali}/u, language: "bn", voiceLanguages: ["bn"] },
  { pattern: /\p{Script=Tamil}/u, language: "ta", voiceLanguages: ["ta"] },
  { pattern: /\p{Script=Telugu}/u, language: "te", voiceLanguages: ["te"] },
  { pattern: /\p{Script=Gujarati}/u, language: "gu", voiceLanguages: ["gu"] },
  { pattern: /\p{Script=Kannada}/u, language: "kn", voiceLanguages: ["kn"] },
  { pattern: /\p{Script=Malayalam}/u, language: "ml", voiceLanguages: ["ml"] },
];

const HAN = /\p{Script=Han}/u;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const LETTER = /\p{L}/u;

const JAPANESE: TextLanguage = { language: "ja", voiceLanguages: ["ja"] };
const CHINESE: TextLanguage = { language: "zh", voiceLanguages: ["zh", "yue", "wuu"] };

/** Enough of a long text to judge it by; the rest is not read. */
const SAMPLE_CODE_POINTS = 4000;
/** Fewer letters than this in the language's script say nothing: a name, a quoted word. */
export const MIN_SCRIPT_LETTERS = 4;
/** The language's share of the letters at which it is named... */
export const SHOW_SHARE = 0.3;
/** ...and the lower share at which a language already named stops being, so it never flickers. */
export const KEEP_SHARE = 0.15;

/**
 * The language of `text` by its script, or null when no single-language script stands out.
 * `current` is the language named last time: it is kept down to a lower share than a new one
 * needs, so a hint does not come and go while the text hovers around the threshold.
 */
export function detectTextLanguage(
  text: string,
  current: string | null = null,
): TextLanguage | null {
  let letters = 0;
  let han = 0;
  let kana = 0;
  const counts = new Map<ScriptRule, number>();
  let read = 0;
  for (const character of text) {
    if (++read > SAMPLE_CODE_POINTS) break;
    if (!LETTER.test(character)) continue;
    letters++;
    if (HAN.test(character)) {
      han++;
      continue;
    }
    if (KANA.test(character)) {
      kana++;
      continue;
    }
    for (const rule of SCRIPT_RULES) {
      if (rule.pattern.test(character)) {
        counts.set(rule, (counts.get(rule) ?? 0) + 1);
        break;
      }
    }
  }
  if (letters === 0) return null;

  // Japanese writes with Han and kana together; Han alone is Chinese.
  const candidates: { language: TextLanguage; count: number }[] = [];
  const cjk = han + kana;
  if (kana >= 2 && kana >= cjk * 0.05) candidates.push({ language: JAPANESE, count: cjk });
  else if (han > 0) candidates.push({ language: CHINESE, count: han });
  for (const [rule, count] of counts) {
    candidates.push({
      language: { language: rule.language, voiceLanguages: rule.voiceLanguages },
      count,
    });
  }

  let best: { language: TextLanguage; count: number } | null = null;
  for (const candidate of candidates) {
    if (!best || candidate.count > best.count) best = candidate;
  }
  if (!best || best.count < MIN_SCRIPT_LETTERS) return null;
  const share = best.count / letters;
  const needed = best.language.language === current ? KEEP_SHARE : SHOW_SHARE;
  return share >= needed ? best.language : null;
}

/** The voice's language, the first subtag of its locale: "zh" for zh-CN, "yue" for yue-CN. */
export function voiceLanguage(voice: Pick<VoiceDto, "locale">): string {
  return voice.locale.split("-")[0]?.toLowerCase() ?? "";
}

/** Multilingual voices read many languages whatever their locale says. */
export function isMultilingualVoice(voice: Pick<VoiceDto, "id">): boolean {
  return /multilingual/i.test(voice.id);
}

/** Han-only text this long is Chinese even to a Japanese voice; shorter may be Japanese kanji. */
const MIN_HAN_FOR_JAPANESE_VOICE = 20;

/**
 * Whether `voice` would read `text` in another language than it is written in: a Chinese voice
 * given Japanese, an English voice given Korean. A Japanese voice is given short Han-only text
 * the benefit of the doubt, since kanji compounds are Japanese too.
 */
export function voiceMismatchesText(
  voice: Pick<VoiceDto, "id" | "locale">,
  detected: TextLanguage,
  text: string,
): boolean {
  if (isMultilingualVoice(voice)) return false;
  const language = voiceLanguage(voice);
  if (detected.voiceLanguages.includes(language)) return false;
  if (detected.language === "zh" && language === "ja") {
    let han = 0;
    let read = 0;
    for (const character of text) {
      if (++read > SAMPLE_CODE_POINTS) break;
      if (HAN.test(character)) han++;
      if (KANA.test(character)) return false;
    }
    return han >= MIN_HAN_FOR_JAPANESE_VOICE;
  }
  return true;
}

/**
 * The voice to offer for text in `detected`: a favorite that reads it, else the first voice of
 * its usual language in the catalog's order (which puts the interface's own region first).
 */
export function suggestVoiceFor(
  detected: TextLanguage,
  orderedVoices: readonly VoiceDto[],
  favoriteIds: ReadonlySet<string>,
): VoiceDto | null {
  const reads = (voice: VoiceDto, language: string) =>
    voiceLanguage(voice) === language && !isMultilingualVoice(voice);
  for (const language of detected.voiceLanguages) {
    const favorite = orderedVoices.find(
      (voice) => favoriteIds.has(voice.id) && reads(voice, language),
    );
    if (favorite) return favorite;
  }
  for (const language of detected.voiceLanguages) {
    const voice = orderedVoices.find((candidate) => reads(candidate, language));
    if (voice) return voice;
  }
  return null;
}
