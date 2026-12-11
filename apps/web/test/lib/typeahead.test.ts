import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createTypeaheadBuffer,
  isTypeaheadKey,
  TYPEAHEAD_RESET_MS,
} from "../../src/lib/typeahead.js";

const key = (k: string, extra: Partial<KeyboardEvent> = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  isComposing: false,
  ...extra,
});

describe("createTypeaheadBuffer", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("gathers letters until the user pauses", () => {
    vi.useFakeTimers();
    const buffer = createTypeaheadBuffer();
    expect(buffer.add("Y")).toBe("y");
    vi.advanceTimersByTime(TYPEAHEAD_RESET_MS - 1);
    expect(buffer.add("ｕ")).toBe("yu");
    vi.advanceTimersByTime(TYPEAHEAD_RESET_MS);
    expect(buffer.query).toBe("");
    expect(buffer.add("j")).toBe("j");
  });

  it("forgets the query on clear", () => {
    const buffer = createTypeaheadBuffer();
    buffer.add("a");
    buffer.clear();
    expect(buffer.query).toBe("");
  });
});

describe("isTypeaheadKey", () => {
  it("takes one printable character", () => {
    expect(isTypeaheadKey(key("a"), "")).toBe(true);
    expect(isTypeaheadKey(key("Ж"), "")).toBe(true);
    expect(isTypeaheadKey(key("Enter"), "")).toBe(false);
    expect(isTypeaheadKey(key("ArrowDown"), "")).toBe(false);
  });

  it("leaves shortcuts and IME composition alone", () => {
    expect(isTypeaheadKey(key("a", { ctrlKey: true }), "")).toBe(false);
    expect(isTypeaheadKey(key("a", { metaKey: true }), "")).toBe(false);
    expect(isTypeaheadKey(key("a", { altKey: true }), "")).toBe(false);
    expect(isTypeaheadKey(key("a", { isComposing: true }), "")).toBe(false);
  });

  it("counts space only within a query, so it can still act on its own", () => {
    expect(isTypeaheadKey(key(" "), "")).toBe(false);
    expect(isTypeaheadKey(key(" "), "new")).toBe(true);
  });
});
