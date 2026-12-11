import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { VoiceDto } from "@edgetts/shared";
import { useI18n } from "../i18n.js";
import { rankActions, rankVoices, type PaletteAction } from "../lib/palette-search.js";
import { formatVoiceGender } from "../lib/voice-catalog.js";
import { localeDisplayName, shortVoiceName } from "../lib/voice-names.js";
import { VoiceAvatar } from "./VoiceAvatar.js";

export interface CommandPaletteProps {
  readonly open: boolean;
  /** Called when the palette closes itself: Escape, a click outside, or a command run. */
  readonly onClose: () => void;
  readonly actions: readonly PaletteAction[];
  readonly voices: readonly VoiceDto[];
  readonly selectedVoiceId: string;
  /** Favorite voices, listed before anything is typed. */
  readonly favoriteVoices: readonly VoiceDto[];
  readonly onSelectVoice: (voiceId: string) => void;
}

type PaletteItem =
  | { readonly kind: "action"; readonly id: string; readonly action: PaletteAction }
  | { readonly kind: "voice"; readonly id: string; readonly voice: VoiceDto };

/** Favorites shown before anything is typed. */
const MAX_FAVORITES_SHOWN = 6;

/**
 * Everything the workbench can do, and every voice, one search away: Ctrl+K (⌘K) or the
 * header button opens it, typing narrows it, arrow keys move, Enter runs. A modal dialog: the
 * page behind is inert while it is open, Tab stays in it, and closing it returns focus to
 * where it was before the command runs, so a command that moves focus keeps its move.
 */
export function CommandPalette(props: CommandPaletteProps) {
  const { open, onClose } = props;
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const pressedOutsideRef = useRef(false);

  /** Opens the dialog, remembering what had focus, and puts focus in the search. */
  const showDialog = useCallback((dialog: HTMLDialogElement): void => {
    const active = document.activeElement;
    returnFocusRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    dialog.querySelector<HTMLInputElement>(".palette-input")?.focus();
  }, []);

  /** Closes the dialog and puts focus back where it was; the caller then tells the page. */
  const closeDialog = useCallback((): void => {
    const dialog = dialogRef.current;
    if (dialog?.hasAttribute("open")) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
    const target = returnFocusRef.current;
    returnFocusRef.current = null;
    if (target?.isConnected && !target.matches(":disabled")) target.focus({ preventScroll: true });
  }, []);

  // The page opens and closes the palette through `open`; closing that way returns focus too.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.hasAttribute("open")) showDialog(dialog);
    else if (!open && dialog.hasAttribute("open")) closeDialog();
  }, [open, showDialog, closeDialog]);

  /** Closes, then runs the command, if any: its own focus move comes after the return. */
  const finish = (command?: () => void): void => {
    closeDialog();
    command?.();
    onClose();
  };

  const handlePointerDown = (e: PointerEvent<HTMLDialogElement>): void => {
    pressedOutsideRef.current = e.target === e.currentTarget;
  };

  return (
    <dialog
      ref={dialogRef}
      className="command-palette"
      aria-label={t("命令面板")}
      // Escape, or the platform's back gesture: closed here so focus is returned.
      onCancel={(e) => {
        e.preventDefault();
        finish();
      }}
      onPointerDown={handlePointerDown}
      onClick={(e) => {
        // Only a press that began on the backdrop closes: a drag out of the search does not.
        if (e.target === e.currentTarget && pressedOutsideRef.current) finish();
        pressedOutsideRef.current = false;
      }}
    >
      {open && <PaletteBody {...props} onFinish={finish} />}
    </dialog>
  );
}

function PaletteBody({
  actions,
  voices,
  selectedVoiceId,
  favoriteVoices,
  onSelectVoice,
  onFinish,
}: CommandPaletteProps & { readonly onFinish: (command?: () => void) => void }) {
  const { locale, t } = useI18n();
  const inputId = useId();
  const listboxId = useId();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const hasQuery = query.trim().length > 0;

  const matchedActions = useMemo(() => rankActions(actions, query), [actions, query]);
  const matchedVoices = useMemo(
    () =>
      hasQuery ? rankVoices(voices, query, locale) : favoriteVoices.slice(0, MAX_FAVORITES_SHOWN),
    [hasQuery, voices, query, locale, favoriteVoices],
  );
  const items = useMemo<PaletteItem[]>(
    () => [
      ...matchedActions.map((action) => ({
        kind: "action" as const,
        id: `${listboxId}-a-${action.id}`,
        action,
      })),
      ...matchedVoices.map((voice) => ({
        kind: "voice" as const,
        id: `${listboxId}-v-${voice.id}`,
        voice,
      })),
    ],
    [matchedActions, matchedVoices, listboxId],
  );
  const active = items.length === 0 ? -1 : Math.min(activeIndex, items.length - 1);
  const activeItem = active >= 0 ? items[active] : undefined;

  // The active option stays in view as the arrow keys move it.
  useEffect(() => {
    if (!activeItem) return;
    const option = document.getElementById(activeItem.id);
    if (option && typeof option.scrollIntoView === "function") {
      option.scrollIntoView({ block: "nearest" });
    }
  }, [activeItem]);

  const run = (item: PaletteItem): void => {
    if (item.kind === "action") onFinish(item.action.run);
    else onFinish(() => onSelectVoice(item.voice.id));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.nativeEvent.isComposing) return;
    const last = items.length - 1;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (last >= 0) setActiveIndex(active >= last ? 0 : active + 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        if (last >= 0) setActiveIndex(active <= 0 ? last : active - 1);
        break;
      case "PageDown":
        e.preventDefault();
        if (last >= 0) setActiveIndex(Math.min(last, active + 8));
        break;
      case "PageUp":
        e.preventDefault();
        if (last >= 0) setActiveIndex(Math.max(0, active - 8));
        break;
      case "Enter":
        e.preventDefault();
        // An Enter still held from opening the palette repeats here: only a fresh press runs.
        if (activeItem && !e.repeat) run(activeItem);
        break;
      case "Escape":
        // Handled here, so it never also cancels a synthesis behind the palette.
        e.preventDefault();
        onFinish();
        break;
      case "Tab":
        // The search is the palette's only stop: Tab stays in it rather than leave the dialog.
        e.preventDefault();
        break;
    }
  };

  const actionsTitleId = `${listboxId}-actions`;
  const voicesTitleId = `${listboxId}-voices`;

  const renderItem = (item: PaletteItem, index: number) => {
    const isActive = index === active;
    const common = {
      id: item.id,
      role: "option" as const,
      "aria-selected": isActive,
      className: `palette-option ${isActive ? "is-active" : ""}`,
      // Moving the pointer picks an option; a list scrolling under a still pointer does not.
      onPointerMove: () => {
        if (!isActive) setActiveIndex(index);
      },
      onClick: () => run(item),
    };
    if (item.kind === "action") {
      return (
        <div key={item.id} {...common}>
          <span className="palette-option-label">{item.action.label}</span>
          {item.action.shortcut && <kbd className="palette-kbd">{item.action.shortcut}</kbd>}
        </div>
      );
    }
    const { voice } = item;
    const current = voice.id === selectedVoiceId;
    return (
      <div key={item.id} {...common} title={voice.displayName}>
        <VoiceAvatar voice={voice} />
        <span className="palette-option-label">{shortVoiceName(voice)}</span>
        <span className="palette-option-meta">
          {`${localeDisplayName(voice.locale, locale) ?? voice.locale} · ${formatVoiceGender(voice.gender, locale)}`}
        </span>
        {current && (
          <svg
            className="palette-check"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-label={t("当前声音")}
            role="img"
          >
            <polyline points="3.5 8.5 6.5 11.5 12.5 5" />
          </svg>
        )}
      </div>
    );
  };

  return (
    <div className="palette-panel">
      <div className="palette-search">
        <svg
          viewBox="0 0 16 16"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5 14 14" />
        </svg>
        <input
          id={inputId}
          className="palette-input"
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeItem?.id}
          aria-label={t("搜索操作或声音")}
          placeholder={t("搜索操作或声音…")}
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
        />
      </div>

      <div id={listboxId} role="listbox" className="palette-list" aria-label={t("命令面板")}>
        {matchedActions.length > 0 && (
          <div role="group" aria-labelledby={actionsTitleId}>
            <div id={actionsTitleId} className="palette-group-title" role="presentation">
              {t("操作")}
            </div>
            {items.map((item, index) => (item.kind === "action" ? renderItem(item, index) : null))}
          </div>
        )}
        {matchedVoices.length > 0 && (
          <div role="group" aria-labelledby={voicesTitleId}>
            <div id={voicesTitleId} className="palette-group-title" role="presentation">
              {hasQuery ? t("声音") : t("收藏的声音")}
            </div>
            {items.map((item, index) => (item.kind === "voice" ? renderItem(item, index) : null))}
          </div>
        )}
        {items.length === 0 && (
          <div className="palette-empty" role="presentation">
            <p>{t("没有匹配“{query}”的操作或声音", { query: query.trim() })}</p>
            <p className="palette-empty-hint">
              {t("可以搜索声音名称、语言，或“下载”“试听”这样的操作。")}
            </p>
          </div>
        )}
      </div>

      <div className="palette-footer" aria-hidden="true">
        <span>
          <kbd className="palette-kbd">↑</kbd>
          <kbd className="palette-kbd">↓</kbd> {t("选择")}
        </span>
        <span>
          <kbd className="palette-kbd">Enter</kbd> {t("执行")}
        </span>
        <span>
          <kbd className="palette-kbd">Esc</kbd> {t("关闭")}
        </span>
      </div>
    </div>
  );
}
