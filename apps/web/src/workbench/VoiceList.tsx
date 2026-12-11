import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { KeyboardEvent } from "react";
import type { VoiceDto } from "@edgetts/shared";
import { useI18n } from "../i18n.js";
import {
  createTypeaheadBuffer,
  findTypeaheadIndex,
  isTypeaheadKey,
  type TypeaheadOption,
} from "../lib/typeahead.js";
import { formatVoiceGender, type VoiceGroup } from "../lib/voice-catalog.js";
import { localeDisplayName, shortVoiceName } from "../lib/voice-names.js";
import { VoiceAvatar } from "./VoiceAvatar.js";

export interface VoiceListProps {
  readonly groups: readonly VoiceGroup[];
  readonly selectedVoiceId: string;
  readonly onSelect: (voiceId: string) => void;
  readonly "aria-label": string;
  readonly disabled?: boolean;
  /** The catalog is still loading: placeholder rows stand in, marked busy. */
  readonly busy?: boolean;
  /** Shown instead of options when there are none: nothing matches, or why there are none. */
  readonly emptyMessage: string;
}

const PAGE_STEP = 8;
/** Placeholder rows while the catalog loads; the list scrolls past whatever does not fit. */
const SKELETON_ROWS = 8;

interface VoiceOptionProps {
  readonly voice: VoiceDto;
  readonly optionId: string;
  readonly selected: boolean;
  readonly meta: string;
  readonly onActivate: (voiceId: string) => void;
}

/** One row. Memoized: moving the selection re-renders the two rows it touches, not all of them. */
const VoiceOption = memo(function VoiceOption({
  voice,
  optionId,
  selected,
  meta,
  onActivate,
}: VoiceOptionProps) {
  return (
    <div
      id={optionId}
      role="option"
      aria-selected={selected}
      data-value={voice.id}
      className="voice-option"
      title={voice.displayName}
      onClick={() => onActivate(voice.id)}
    >
      <VoiceAvatar voice={voice} />
      <span className="voice-option-name">{shortVoiceName(voice)}</span>
      <span className="voice-option-meta">{meta}</span>
    </div>
  );
});

/**
 * An always-visible single-select listbox. Selection follows focus (choosing a voice is cheap
 * and reversible), which keeps arrow-key browsing to one keystroke per voice. Typing a name
 * jumps to it, like any listbox: "y" moves to the next voice starting with Y, "yunx" to Yunxi.
 *
 * Memoized, so typing in the editor or synthesis progress does not re-render hundreds of rows;
 * callers keep `groups` and `onSelect` stable between changes.
 */
const VoiceListBox = forwardRef<HTMLDivElement | null, VoiceListProps>(function VoiceList(
  {
    groups,
    selectedVoiceId,
    onSelect,
    "aria-label": ariaLabel,
    disabled = false,
    busy = false,
    emptyMessage,
  },
  ref,
) {
  const { locale } = useI18n();
  const listRef = useRef<HTMLDivElement | null>(null);
  useImperativeHandle(ref, () => listRef.current as HTMLDivElement);
  const idPrefix = useId();
  const optionId = (voiceId: string) => `${idPrefix}-${voiceId}`;

  const orderedVoices = useMemo(() => groups.flatMap((group) => group.voices), [groups]);
  const orderedIds = useMemo(() => orderedVoices.map((voice) => voice.id), [orderedVoices]);
  // What type-ahead matches: the name shown, then the ID ("ja-JP-…" finds Japanese voices).
  // Built at the first typed letter, never during render: most visits never type into the list.
  const typeaheadCache = useRef<{
    voices: readonly VoiceDto[];
    options: readonly TypeaheadOption[];
  } | null>(null);
  const typeaheadOptions = (): readonly TypeaheadOption[] => {
    if (typeaheadCache.current?.voices !== orderedVoices) {
      typeaheadCache.current = {
        voices: orderedVoices,
        options: orderedVoices.map((voice) => ({
          label: shortVoiceName(voice),
          secondaryLabel: voice.id,
        })),
      };
    }
    return typeaheadCache.current.options;
  };
  const [typeahead] = useState(createTypeaheadBuffer);
  useEffect(() => () => typeahead.clear(), [typeahead]);
  const selectedIndex = orderedIds.indexOf(selectedVoiceId);
  const isEmpty = orderedIds.length === 0;
  const inactive = disabled || isEmpty;

  // Keep the selected voice in view when it changes by keyboard, filter or restore. Only the
  // list scrolls: scrollIntoView would also move the page, e.g. jump to the list on mobile.
  // The first time it appears it is centred, so a restored voice shows its neighbours; after
  // that the list moves as little as possible, one row per arrow key.
  const hasRevealedSelection = useRef(false);
  useEffect(() => {
    const list = listRef.current;
    if (!list || selectedIndex < 0) return;
    const option = document.getElementById(optionId(selectedVoiceId));
    if (!option) return;
    if (!hasRevealedSelection.current) {
      hasRevealedSelection.current = true;
      list.scrollTop = option.offsetTop - (list.clientHeight - option.offsetHeight) / 2;
      return;
    }
    // Scrolling up onto the first voice of a group also reveals the group's header.
    const previous = option.previousElementSibling;
    const header =
      previous instanceof HTMLElement && previous.classList.contains("voice-group-header")
        ? previous
        : null;
    const top = header ? header.offsetTop : option.offsetTop;
    const bottom = option.offsetTop + option.offsetHeight;
    if (top < list.scrollTop) {
      list.scrollTop = top;
    } else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
    // optionId is derived from the stable idPrefix.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVoiceId, selectedIndex]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (inactive) return;
    const last = orderedIds.length - 1;
    const current = selectedIndex < 0 ? -1 : selectedIndex;
    const key = {
      key: event.key,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
      isComposing: event.nativeEvent.isComposing,
    };
    // "/" is the page's shortcut to the voice search, never the start of a name.
    if (event.key !== "/" && isTypeaheadKey(key, typeahead.query)) {
      event.preventDefault();
      const match = findTypeaheadIndex(typeaheadOptions(), typeahead.add(event.key), current);
      const voiceId = match >= 0 ? orderedIds[match] : undefined;
      if (voiceId && voiceId !== selectedVoiceId) onSelect(voiceId);
      return;
    }
    const targets: Record<string, number> = {
      ArrowDown: Math.min(last, current + 1),
      ArrowUp: Math.max(0, current < 0 ? 0 : current - 1),
      PageDown: Math.min(last, current + PAGE_STEP),
      PageUp: Math.max(0, current - PAGE_STEP),
      Home: 0,
      End: last,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const voiceId = orderedIds[target];
    if (voiceId && voiceId !== selectedVoiceId) onSelect(voiceId);
  };

  const activate = useCallback(
    (voiceId: string): void => {
      if (inactive) return;
      onSelect(voiceId);
      listRef.current?.focus();
    },
    [inactive, onSelect],
  );

  return (
    <div
      ref={listRef}
      className="voice-list"
      role="listbox"
      aria-label={ariaLabel}
      aria-disabled={inactive}
      aria-busy={busy || undefined}
      aria-activedescendant={selectedIndex >= 0 ? optionId(selectedVoiceId) : undefined}
      data-value={selectedVoiceId}
      tabIndex={inactive ? -1 : 0}
      onKeyDown={handleKeyDown}
    >
      {isEmpty && busy ? (
        <>
          <p className="visually-hidden">{emptyMessage}</p>
          {Array.from({ length: SKELETON_ROWS }, (_, index) => (
            <div key={index} className="voice-skeleton" aria-hidden="true">
              <span className="voice-skeleton-avatar" />
              <span
                className="voice-skeleton-name"
                style={{ width: `${44 + ((index * 17) % 36)}%` }}
              />
            </div>
          ))}
        </>
      ) : isEmpty ? (
        <p className="voice-list-empty">{emptyMessage}</p>
      ) : (
        groups.map((group) => {
          const regionName = group.locale ? localeDisplayName(group.locale, locale) : null;
          return (
            <div key={group.label} role="group" aria-label={group.label} className="voice-group">
              <div className="voice-group-header" aria-hidden="true">
                <span>{regionName ?? group.label}</span>
                {regionName && <span className="voice-group-code">{group.locale}</span>}
              </div>
              {group.voices.map((voice) => (
                <VoiceOption
                  key={voice.id}
                  voice={voice}
                  optionId={optionId(voice.id)}
                  selected={voice.id === selectedVoiceId}
                  meta={
                    // A locale group already names the locale; favorites mix them.
                    group.locale
                      ? formatVoiceGender(voice.gender, locale)
                      : `${voice.locale} · ${formatVoiceGender(voice.gender, locale)}`
                  }
                  onActivate={activate}
                />
              ))}
            </div>
          );
        })
      )}
    </div>
  );
});

export const VoiceList = memo(VoiceListBox);
