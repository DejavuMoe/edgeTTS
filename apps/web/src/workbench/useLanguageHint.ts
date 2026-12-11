import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { VoiceDto } from "@edgetts/shared";
import type { UiLocale } from "../i18n.js";
import {
  detectTextLanguage,
  suggestVoiceFor,
  voiceMismatchesText,
  type TextLanguage,
} from "../lib/text-language.js";
import { getGroupedVoices } from "../lib/voice-catalog.js";

/**
 * A language is named only once the text has settled on it for this long, so the hint never
 * appears in the middle of a word being typed.
 */
export const LANGUAGE_HINT_SETTLE_MS = 700;

export interface LanguageHintOptions {
  readonly text: string;
  readonly voice: VoiceDto | undefined;
  readonly voices: readonly VoiceDto[];
  readonly favoriteIds: ReadonlySet<string>;
  readonly uiLocale: UiLocale;
  readonly selectVoice: (voiceId: string) => void;
}

export interface LanguageHint {
  /** The text's language, a BCP 47 primary subtag. */
  readonly language: string;
  readonly voice: VoiceDto;
  /** The voice to change to. */
  readonly suggestion: VoiceDto;
}

/** A change made from the hint, which can be taken back until the text or voice changes. */
export interface LanguageSwitch {
  readonly from: VoiceDto;
  readonly to: VoiceDto;
}

const EMPTY_SET: ReadonlySet<string> = new Set();

/**
 * Notices when the selected voice does not speak the language the text is written in, such as
 * Japanese text for a Chinese voice, and offers the voice that does. Changing voice from the
 * hint can be undone; a hint dismissed, or undone, stays away for that language and voice.
 */
export function useLanguageHint({
  text,
  voice,
  voices,
  favoriteIds,
  uiLocale,
  selectVoice,
}: LanguageHintOptions) {
  const deferredText = useDeferredValue(text);
  const [language, setLanguage] = useState<TextLanguage | null>(null);
  const languageRef = useRef<TextLanguage | null>(null);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(EMPTY_SET);
  const [switched, setSwitched] = useState<(LanguageSwitch & { text: string }) | null>(null);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    const current = languageRef.current;
    const next = detectTextLanguage(deferredText, current?.language ?? null);
    if (next?.language === current?.language) return;
    if (!next) {
      setLanguage(null);
      return;
    }
    const timer = setTimeout(() => setLanguage(next), LANGUAGE_HINT_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [deferredText]);

  // The whole catalog in the order the list shows it, whatever the list is filtered to.
  const orderedVoices = useMemo(
    () => getGroupedVoices(voices, EMPTY_SET, uiLocale).flatMap((group) => group.voices),
    [voices, uiLocale],
  );

  const mismatch =
    language && voice && voiceMismatchesText(voice, language, deferredText) ? language : null;
  const suggestion = mismatch ? suggestVoiceFor(mismatch, orderedVoices, favoriteIds) : null;
  const key = mismatch && voice ? `${mismatch.language}|${voice.id}` : "";
  const hint: LanguageHint | null =
    mismatch && voice && suggestion && !dismissed.has(key)
      ? { language: mismatch.language, voice, suggestion }
      : null;

  const dismissFor = (languageCode: string, voiceId: string): void => {
    setDismissed((previous) => new Set(previous).add(`${languageCode}|${voiceId}`));
  };

  /** Changes to the suggested voice. */
  const accept = (): void => {
    if (!hint) return;
    selectVoice(hint.suggestion.id);
    setSwitched({ from: hint.voice, to: hint.suggestion, text });
  };

  /** Puts the voice back as it was, and lets this text keep it. */
  const undo = (): void => {
    if (!switched) return;
    selectVoice(switched.from.id);
    if (language) dismissFor(language.language, switched.from.id);
    setSwitched(null);
  };

  const dismiss = (): void => {
    if (hint) dismissFor(hint.language, hint.voice.id);
  };

  // The undo lasts while nothing else has moved: the same text, the voice it changed to.
  const lastSwitch =
    switched && switched.text === text && voice?.id === switched.to.id ? switched : null;

  return { hint, switched: lastSwitch as LanguageSwitch | null, accept, undo, dismiss };
}
