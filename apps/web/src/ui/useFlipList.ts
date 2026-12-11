import { useLayoutEffect, useRef, type RefObject } from "react";

const FLIP_MS = 260;
// Fast out, gentle landing: what moved arrives without bouncing past where it belongs.
const FLIP_EASING = "cubic-bezier(0.2, 0.8, 0.2, 1)";

interface Offset {
  readonly x: number;
  readonly y: number;
}

/**
 * FLIP for a keyed list. Every commit records where each item sits within the list; when the
 * keys change, items that moved slide over from where they were and new ones grow in where they
 * land, so a list that gains an item at its front shifts visibly instead of jumping.
 *
 * Items are the list's descendants with a `data-flip-key`. Positions are relative to the list,
 * so scrolling and anything above it moving are not mistaken for a move. Nothing animates under
 * reduced motion, on the list's first render, or where the Web Animations API is missing.
 */
export function useFlipList(listRef: RefObject<HTMLElement | null>, keys: readonly string[]): void {
  const offsets = useRef(new Map<string, Offset>());
  const previousSignature = useRef<string | null>(null);
  const signature = keys.join("\n");

  // No dependencies on purpose: positions are re-measured after every commit, so a change in
  // wording or width since the keys last changed never makes an item fly from a stale place.
  useLayoutEffect(() => {
    const list = listRef.current;
    const before = offsets.current;
    const changed = previousSignature.current !== null && previousSignature.current !== signature;
    previousSignature.current = list ? signature : null;
    offsets.current = new Map();
    if (!list) return;

    const origin = list.getBoundingClientRect();
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    for (const item of list.querySelectorAll<HTMLElement>("[data-flip-key]")) {
      const key = item.dataset.flipKey;
      if (key === undefined) continue;
      const rect = item.getBoundingClientRect();
      const offset = { x: rect.left - origin.left, y: rect.top - origin.top };
      offsets.current.set(key, offset);
      if (!changed || reduceMotion || typeof item.animate !== "function") continue;

      const was = before.get(key);
      if (!was) {
        item.animate(
          [
            { opacity: 0, transform: "scale(0.94)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: FLIP_MS, easing: FLIP_EASING },
        );
      } else if (was.x !== offset.x || was.y !== offset.y) {
        item.animate(
          [
            { transform: `translate(${was.x - offset.x}px, ${was.y - offset.y}px)` },
            { transform: "none" },
          ],
          { duration: FLIP_MS, easing: FLIP_EASING },
        );
      }
    }
  });
}
