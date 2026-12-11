import type { VoiceDto } from "@edgetts/shared";
import type { UiLocale } from "../i18n.js";
import { matchesVoiceSearch } from "./voice-catalog.js";
import { shortVoiceName } from "./voice-names.js";

/** Something the command palette can do. */
export interface PaletteAction {
  readonly id: string;
  /** What it is called in the interface language. */
  readonly label: string;
  /**
   * Other words it answers to, in every interface language and the words people use for it,
   * so "clear" finds 清空 and 导出 finds Download whatever the interface language.
   */
  readonly keywords: string;
  /** The key that does the same outside the palette, as shown to the user. */
  readonly shortcut?: string | undefined;
  readonly run: () => void;
}

/** Voices listed for a query at most; the voice list itself holds the rest. */
export const MAX_PALETTE_VOICES = 20;

/** Case- and width-insensitive form: "ＤＯＷＮ" matches "down". */
function searchForm(text: string): string {
  return text.normalize("NFKC").toLowerCase();
}

/**
 * The actions that match `query`, best first. Every word of the query must appear in the label
 * or keywords; a label that starts with the query ranks first, then one that contains it, then
 * a match on keywords alone. An empty query keeps every action in its own order.
 */
export function rankActions(
  actions: readonly PaletteAction[],
  query: string,
): readonly PaletteAction[] {
  const q = searchForm(query.trim());
  if (!q) return actions;
  const words = q.split(/\s+/);
  const ranked: { action: PaletteAction; rank: number; order: number }[] = [];
  actions.forEach((action, order) => {
    const label = searchForm(action.label);
    const haystack = `${label}\n${searchForm(action.keywords)}`;
    if (!words.every((word) => haystack.includes(word))) return;
    const rank = label.startsWith(q) ? 0 : label.includes(q) ? 1 : 2;
    ranked.push({ action, rank, order });
  });
  ranked.sort((a, b) => a.rank - b.rank || a.order - b.order);
  return ranked.map(({ action }) => action);
}

/**
 * The voices that match `query` the way the voice search does (name, ID, language in any
 * interface language, gender), those whose name starts with it first, at most `limit`.
 */
export function rankVoices(
  voices: readonly VoiceDto[],
  query: string,
  uiLocale: UiLocale,
  limit = MAX_PALETTE_VOICES,
): readonly VoiceDto[] {
  const q = searchForm(query.trim());
  if (!q) return [];
  const starts: VoiceDto[] = [];
  const contains: VoiceDto[] = [];
  for (const voice of voices) {
    if (!matchesVoiceSearch(voice, q, uiLocale)) continue;
    (searchForm(shortVoiceName(voice)).startsWith(q) ? starts : contains).push(voice);
  }
  return [...starts, ...contains].slice(0, limit);
}
