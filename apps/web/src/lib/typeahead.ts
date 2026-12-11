/** An option as type-ahead sees it: what it is called, and an optional second name. */
export interface TypeaheadOption {
  readonly label: string;
  readonly secondaryLabel?: string | undefined;
  readonly disabled?: boolean | undefined;
}

/** Type-ahead keeps adding letters to the search until the user pauses this long. */
export const TYPEAHEAD_RESET_MS = 500;

/** Case- and width-insensitive form for prefix matching: "ＪＡ" types as "ja". */
export function typeaheadForm(text: string): string {
  return text.normalize("NFKC").toLowerCase();
}

/**
 * The option type-ahead moves to for `query` (already in typeahead form): the first enabled
 * option, searching onward from `from` and wrapping, whose label or secondary label starts with
 * it. A single letter starts after `from`, so pressing it again moves to the next match; a
 * longer query keeps the current option while it still matches. A run of one repeated letter
 * ("zzz") that matches nothing cycles through that letter's options, like a native select.
 */
export function findTypeaheadIndex(
  options: readonly TypeaheadOption[],
  query: string,
  from: number,
): number {
  const startsWith = (start: number, prefix: string): number => {
    for (let step = 0; step < options.length; step++) {
      const index = (((start + step) % options.length) + options.length) % options.length;
      const option = options[index];
      if (!option || option.disabled) continue;
      if (
        typeaheadForm(option.label).startsWith(prefix) ||
        (option.secondaryLabel !== undefined &&
          typeaheadForm(option.secondaryLabel).startsWith(prefix))
      ) {
        return index;
      }
    }
    return -1;
  };

  const chars = Array.from(query);
  const first = chars[0] ?? "";
  if (chars.length <= 1) return startsWith(from + 1, query);
  const match = startsWith(from, query);
  if (match >= 0 || !chars.every((c) => c === first)) return match;
  return startsWith(from + 1, first);
}

/**
 * The letters typed so far, gathered until a pause. `add` returns the query including the new
 * key; `clear` forgets it, e.g. when the list it searched closes.
 */
export function createTypeaheadBuffer(resetMs = TYPEAHEAD_RESET_MS) {
  let query = "";
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    get query(): string {
      return query;
    },
    add(key: string): string {
      clearTimeout(timer);
      query += typeaheadForm(key);
      timer = setTimeout(() => {
        query = "";
      }, resetMs);
      return query;
    },
    clear(): void {
      clearTimeout(timer);
      query = "";
    },
  };
}

/**
 * Whether a key press is a character for type-ahead: one printable character, not part of a
 * shortcut or an IME composition. Space counts only once a query is being typed, so it can
 * still open, select or toggle on its own.
 */
export function isTypeaheadKey(
  e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "isComposing">,
  query: string,
): boolean {
  return (
    Array.from(e.key).length === 1 &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    !e.isComposing &&
    !(e.key === " " && query === "")
  );
}
