import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { useFlipList } from "../../src/ui/useFlipList.js";

/** A row of chips laid out left to right, 100px apart, in the order given. */
function Row({ keys }: { keys: readonly string[] }) {
  const ref = useRef<HTMLUListElement | null>(null);
  useFlipList(ref, keys);
  return (
    <ul ref={ref}>
      {keys.map((key) => (
        <li key={key} data-flip-key={key}>
          {key}
        </li>
      ))}
    </ul>
  );
}

function rect(x: number): DOMRect {
  return { left: x, top: 0, right: x + 80, bottom: 20, width: 80, height: 20, x, y: 0 } as DOMRect;
}

describe("useFlipList", () => {
  let animate: ReturnType<typeof vi.fn>;
  let reduceMotion = false;

  beforeEach(() => {
    reduceMotion = false;
    animate = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "animate", {
      configurable: true,
      value: animate,
    });
    // Each chip sits at its index times 100px; the list itself at the origin.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element,
    ) {
      if (this.tagName === "LI") {
        return rect([...this.parentElement!.children].indexOf(this) * 100);
      }
      return rect(0);
    });
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: (query: string) => ({
        matches: query.includes("reduce") && reduceMotion,
        media: query,
      }),
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    Reflect.deleteProperty(HTMLElement.prototype, "animate");
    Reflect.deleteProperty(window, "matchMedia");
  });

  const animatedKeys = () =>
    animate.mock.contexts.map((element) => (element as HTMLElement).dataset.flipKey);

  it("leaves the first render alone", () => {
    render(<Row keys={["a", "b"]} />);
    expect(animate).not.toHaveBeenCalled();
  });

  it("slides moved items from where they were and grows in new ones", () => {
    const { rerender } = render(<Row keys={["a", "b"]} />);
    rerender(<Row keys={["c", "a", "b"]} />);

    expect(animatedKeys()).toEqual(["c", "a", "b"]);
    const [enter, moveA, moveB] = animate.mock.calls;
    expect(enter![0]).toEqual([
      { opacity: 0, transform: "scale(0.94)" },
      { opacity: 1, transform: "none" },
    ]);
    // "a" was at 0 and is now at 100: it starts 100px to the left of its new place.
    expect(moveA![0]).toEqual([{ transform: "translate(-100px, 0px)" }, { transform: "none" }]);
    expect(moveB![0]).toEqual([{ transform: "translate(-100px, 0px)" }, { transform: "none" }]);
  });

  it("does not animate a render that changed nothing in the list", () => {
    const { rerender } = render(<Row keys={["a", "b"]} />);
    rerender(<Row keys={["a", "b"]} />);
    expect(animate).not.toHaveBeenCalled();
  });

  it("keeps still under reduced motion", () => {
    reduceMotion = true;
    const { rerender } = render(<Row keys={["a"]} />);
    rerender(<Row keys={["b", "a"]} />);
    expect(animate).not.toHaveBeenCalled();
  });
});
