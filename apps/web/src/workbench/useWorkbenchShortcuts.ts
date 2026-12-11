import { useEffect, useRef } from "react";

export interface WorkbenchShortcuts {
  /** Ctrl+K (⌘K): opens the command palette, or closes it when open. */
  readonly onTogglePalette: () => void;
  /** "/": the voice search, as on most sites with one search box. */
  readonly onFocusVoiceSearch: () => void;
}

/** Where typing "/" types a slash: text fields, editable content and the palette's search. */
function typesText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) {
    return !["button", "checkbox", "radio", "range", "reset", "submit", "file", "color"].includes(
      target.type,
    );
  }
  return target.closest("dialog") !== null;
}

/**
 * The page's own shortcuts besides synthesize and cancel. Ctrl+K (⌘K) works everywhere, even
 * while typing, as in most web apps with a command palette. "/" works wherever it would not
 * type a slash, and never when a control has already used the key.
 */
export function useWorkbenchShortcuts(shortcuts: WorkbenchShortcuts): void {
  const latest = useRef(shortcuts);
  useEffect(() => {
    latest.current = shortcuts;
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.isComposing) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!e.repeat) latest.current.onTogglePalette();
        return;
      }
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !typesText(e.target)) {
        e.preventDefault();
        latest.current.onFocusVoiceSearch();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}
