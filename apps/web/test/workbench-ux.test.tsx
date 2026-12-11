import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { VoiceDto } from "@edgetts/shared";
import { App } from "../src/App.js";
import { WORKBENCH_FAVORITES_KEY } from "../src/lib/voice-favorites.js";

/**
 * The workbench's quicker paths and its ways out: the command palette, keyboard shortcuts,
 * rescue from an empty voice search, retrying what failed, and the hint when the voice does not
 * speak the text's language.
 */

const voices: readonly VoiceDto[] = [
  {
    id: "zh-CN-XiaoxiaoNeural",
    displayName: "Microsoft Xiaoxiao",
    locale: "zh-CN",
    gender: "Female",
  },
  { id: "zh-CN-YunxiNeural", displayName: "Microsoft Yunxi", locale: "zh-CN", gender: "Male" },
  { id: "en-US-JennyNeural", displayName: "Microsoft Jenny", locale: "en-US", gender: "Female" },
  { id: "ja-JP-NanamiNeural", displayName: "Microsoft Nanami", locale: "ja-JP", gender: "Female" },
];

type Route = (init?: RequestInit) => Response | Promise<Response>;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function audio(): Response {
  return new Response(new Uint8Array([1, 2, 3, 4]), {
    status: 200,
    headers: { "Content-Type": "audio/mpeg" },
  });
}

/** A speech request that stays pending until aborted. */
function pendingSpeech(init?: RequestInit): Promise<Response> {
  return new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => {
      const error = new Error("Aborted");
      error.name = "AbortError";
      reject(error);
    });
  });
}

let routes: Record<string, Route>;
let fetchMock: Mock<typeof fetch>;

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

const calls = (url: string): number =>
  fetchMock.mock.calls.filter(([input]) => requestUrl(input) === url).length;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  let counter = 0;
  globalThis.URL.createObjectURL = vi.fn(() => `blob:http://localhost/ux-${++counter}`);
  globalThis.URL.revokeObjectURL = vi.fn();
  window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
  routes = {
    "/api/health": () => json({ status: "ok" }),
    "/api/voices": () => json({ voices }),
    "/api/speech": () => audio(),
  };
  fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const route = routes[requestUrl(input)];
    return route ? route(init) : new Response(null, { status: 404 });
  });
  globalThis.fetch = fetchMock;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function renderApp(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("option", { name: /Xiaoxiao/ });
  return user;
}

const textEditor = () => screen.getByLabelText(/文本内容/i) as HTMLTextAreaElement;
const voiceList = () => screen.getByRole("listbox", { name: /选择声音/ });
const voiceSearch = () => screen.getByRole("searchbox", { name: /搜索声音/ }) as HTMLInputElement;
const palette = () => document.querySelector<HTMLDialogElement>("dialog.command-palette")!;
const paletteInput = () => within(palette()).getByRole("combobox");

describe("command palette", () => {
  it("opens with Ctrl+K, puts focus in its search, and returns focus when closed", async () => {
    const user = await renderApp();
    await user.click(textEditor());

    await user.keyboard("{Control>}k{/Control}");
    expect(palette().hasAttribute("open")).toBe(true);
    expect(palette().getAttribute("aria-label")).toBe("命令面板");
    expect(document.activeElement).toBe(paletteInput());
    // The shortcut never types into the text it was pressed in.
    expect(textEditor().value).toBe("");

    await user.keyboard("{Escape}");
    expect(palette().hasAttribute("open")).toBe(false);
    expect(document.activeElement).toBe(textEditor());

    // ⌘K too, and the same keys close it again.
    await user.keyboard("{Meta>}k{/Meta}");
    expect(palette().hasAttribute("open")).toBe(true);
    await user.keyboard("{Meta>}k{/Meta}");
    expect(palette().hasAttribute("open")).toBe(false);
  });

  it("opens from the header button, which says what it is and how to reach it", async () => {
    const user = await renderApp();
    const button = screen.getByRole("button", { name: "命令面板" });
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    expect(button.getAttribute("aria-keyshortcuts")).toBe("Control+K Meta+K");

    await user.click(button);
    expect(palette().hasAttribute("open")).toBe(true);
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(button);
  });

  it("lists only what can be done now, and runs the highlighted action on Enter", async () => {
    const user = await renderApp();
    await user.keyboard("{Control>}k{/Control}");
    const options = () =>
      within(palette())
        .getAllByRole("option")
        .map((o) => o.textContent);
    // No text yet: nothing to synthesize, clear or download.
    expect(options().join()).not.toMatch(/合成语音|清空|下载/);
    await user.keyboard("{Escape}");

    fireEvent.change(textEditor(), { target: { value: "Palette text" } });
    await user.keyboard("{Control>}k{/Control}");
    expect(options().join()).toMatch(/合成语音/);

    await user.type(paletteInput(), "清空");
    const active = within(palette()).getByRole("option", { selected: true });
    expect(active.textContent).toContain("清空");
    expect(paletteInput().getAttribute("aria-activedescendant")).toBe(active.id);

    await user.keyboard("{Enter}");
    expect(palette().hasAttribute("open")).toBe(false);
    expect(textEditor().value).toBe("");

    // What was just done can be undone from the palette as well.
    await user.keyboard("{Control>}k{/Control}");
    await user.type(paletteInput(), "撤销");
    await user.keyboard("{Enter}");
    expect(textEditor().value).toBe("Palette text");
  });

  it("finds voices by name and language, and choosing one selects it", async () => {
    const user = await renderApp();
    await user.keyboard("{Control>}k{/Control}");
    // Before anything is typed, the favorites are listed: none yet.
    expect(within(palette()).queryByText("收藏的声音")).toBeNull();

    await user.type(paletteInput(), "jenny");
    const jenny = within(palette()).getByRole("option", { name: /Jenny/ });
    expect(jenny.getAttribute("aria-selected")).toBe("true");
    await user.keyboard("{Enter}");

    expect(palette().hasAttribute("open")).toBe(false);
    expect(voiceList().getAttribute("data-value")).toBe("en-US-JennyNeural");

    // Arrow keys move through the matches and wrap; a click runs one directly.
    await user.keyboard("{Control>}k{/Control}");
    await user.type(paletteInput(), "neural");
    const matches = within(palette()).getAllByRole("option");
    expect(matches.length).toBe(voices.length);
    await user.keyboard("{ArrowUp}");
    expect(matches.at(-1)!.getAttribute("aria-selected")).toBe("true");
    await user.click(within(palette()).getByRole("option", { name: /Yunxi/ }));
    expect(voiceList().getAttribute("data-value")).toBe("zh-CN-YunxiNeural");
  });

  it("says when nothing matches, and how to search instead", async () => {
    const user = await renderApp();
    await user.keyboard("{Control>}k{/Control}");
    await user.type(paletteInput(), "zzzz");
    expect(within(palette()).queryAllByRole("option")).toHaveLength(0);
    expect(within(palette()).getByText("没有匹配“zzzz”的操作或声音")).toBeDefined();
  });

  it("closes on Escape without cancelling the synthesis behind it", async () => {
    routes["/api/speech"] = pendingSpeech;
    const user = await renderApp();
    fireEvent.change(textEditor(), { target: { value: "Keep going" } });
    fireEvent.keyDown(document.body, { key: "Enter", ctrlKey: true });
    await screen.findByRole("button", { name: "取消合成" });

    await user.keyboard("{Control>}k{/Control}");
    await user.keyboard("{Escape}");

    expect(palette().hasAttribute("open")).toBe(false);
    expect(screen.getByRole("button", { name: "取消合成" })).toBeDefined();
    expect(screen.queryByText("已取消生成")).toBeNull();
  });

  it("runs nothing from an Enter still held when it opened", async () => {
    const user = await renderApp();
    fireEvent.change(textEditor(), { target: { value: "Held" } });
    await user.keyboard("{Control>}k{/Control}");
    fireEvent.keyDown(paletteInput(), { key: "Enter", repeat: true });
    expect(palette().hasAttribute("open")).toBe(true);
    expect(calls("/api/speech")).toBe(0);
  });
});

describe("keyboard shortcuts", () => {
  it("jumps to the voice search with / from anywhere but a text field", async () => {
    const user = await renderApp();
    voiceList().focus();
    await user.keyboard("/");
    expect(document.activeElement).toBe(voiceSearch());
    expect(voiceSearch().value).toBe("");

    // In the text, / is a character like any other.
    await user.type(textEditor(), "a/b");
    expect(textEditor().value).toBe("a/b");
    expect(document.activeElement).toBe(textEditor());
  });

  it("selects a voice by typing its name, or its language code, in the list", async () => {
    const user = await renderApp();
    voiceList().focus();
    await user.keyboard("y");
    expect(voiceList().getAttribute("data-value")).toBe("zh-CN-YunxiNeural");
    await new Promise((resolve) => setTimeout(resolve, 600));
    await user.keyboard("ja");
    expect(voiceList().getAttribute("data-value")).toBe("ja-JP-NanamiNeural");
  });

  it("synthesizes once for Ctrl+Enter held down", async () => {
    routes["/api/speech"] = pendingSpeech;
    await renderApp();
    fireEvent.change(textEditor(), { target: { value: "Once" } });

    fireEvent.keyDown(document.body, { key: "Enter", ctrlKey: true, repeat: true });
    expect(calls("/api/speech")).toBe(0);
    fireEvent.keyDown(document.body, { key: "Enter", ctrlKey: true });
    await screen.findByRole("button", { name: "取消合成" });
    expect(calls("/api/speech")).toBe(1);
  });

  it("keeps an Enter held from starting a synthesis off the cancel button that took focus", async () => {
    routes["/api/speech"] = pendingSpeech;
    await renderApp();
    fireEvent.change(textEditor(), { target: { value: "Hold" } });
    fireEvent.keyDown(document.body, { key: "Enter", ctrlKey: true });
    const cancel = await screen.findByRole("button", { name: "取消合成" });

    const repeated = createEvent.keyDown(cancel, { key: "Enter", repeat: true });
    fireEvent(cancel, repeated);
    expect(repeated.defaultPrevented).toBe(true);

    const fresh = createEvent.keyDown(cancel, { key: "Enter" });
    fireEvent(cancel, fresh);
    expect(fresh.defaultPrevented).toBe(false);
  });

  it("focuses the text, rather than doing nothing, when Ctrl+Enter has no text to read", async () => {
    await renderApp();
    voiceList().focus();
    fireEvent.keyDown(voiceList(), { key: "Enter", ctrlKey: true });
    expect(document.activeElement).toBe(textEditor());
    expect(calls("/api/speech")).toBe(0);
  });
});

describe("rescue from an empty voice search", () => {
  it("suggests the voices a mistyped name was close to", async () => {
    const user = await renderApp();
    await user.type(voiceSearch(), "Nanmi");
    expect(voiceList().textContent).toContain("没有匹配的声音");
    expect(screen.getByText("你是不是要找：")).toBeDefined();

    await user.click(screen.getByRole("button", { name: "Nanami" }));
    expect(voiceList().getAttribute("data-value")).toBe("ja-JP-NanamiNeural");
    expect(voiceSearch().value).toBe("");
    expect(document.activeElement).toBe(voiceList());
  });

  it("offers the matches a favorites filter hides", async () => {
    window.localStorage.setItem(
      WORKBENCH_FAVORITES_KEY,
      JSON.stringify({ voiceIds: ["zh-CN-XiaoxiaoNeural"] }),
    );
    const user = await renderApp();
    await user.click(screen.getByRole("checkbox", { name: /只看收藏/ }));
    await user.type(voiceSearch(), "jenny");

    await user.click(screen.getByRole("button", { name: "包括未收藏的声音（1）" }));
    expect(screen.getByRole("option", { name: /Jenny/ })).toBeDefined();
    expect((screen.getByRole("checkbox", { name: /只看收藏/ }) as HTMLInputElement).checked).toBe(
      false,
    );
    expect(voiceSearch().value).toBe("jenny");
    expect(document.activeElement).toBe(voiceList());
  });

  it("clears every filter in one step", async () => {
    const user = await renderApp();
    await user.type(voiceSearch(), "zzzz");
    await user.click(screen.getByRole("button", { name: "清除筛选" }));
    expect(voiceSearch().value).toBe("");
    expect(screen.getAllByRole("option")).toHaveLength(voices.length);
  });
});

describe("recovering from failures", () => {
  it("retries a voice catalog that failed to load", async () => {
    let fail = true;
    routes["/api/voices"] = () => (fail ? new Response(null, { status: 500 }) : json({ voices }));
    const user = userEvent.setup();
    render(<App />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("无法加载语音列表");
    fail = false;
    await user.click(screen.getByRole("button", { name: "重试" }));

    await screen.findByRole("option", { name: /Xiaoxiao/ });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says the network is gone, and loads the catalog by itself once it is back", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    routes["/api/voices"] = () => Promise.reject(new TypeError("Failed to fetch"));
    routes["/api/health"] = () => Promise.reject(new TypeError("Failed to fetch"));
    render(<App />);

    expect((await screen.findByRole("alert")).textContent).toBe("网络已断开，恢复连接后会自动重试");
    await screen.findByText("离线");

    online.mockReturnValue(true);
    routes["/api/voices"] = () => json({ voices });
    routes["/api/health"] = () => json({ status: "ok" });
    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    await screen.findByRole("option", { name: /Xiaoxiao/ });
    await screen.findByText("正常");
  });

  it("shows when the connection drops while the page is open", async () => {
    await renderApp();
    await screen.findByText("正常");
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByText("离线")).toBeDefined();
  });

  it("retries a synthesis that failed, from the error itself", async () => {
    let busy = true;
    routes["/api/speech"] = () => (busy ? new Response(null, { status: 503 }) : audio());
    const user = await renderApp();
    fireEvent.change(textEditor(), { target: { value: "Retry me" } });
    await user.click(screen.getByRole("button", { name: "合成语音" }));

    expect((await screen.findByRole("alert")).textContent).toBe("服务当前繁忙");
    busy = false;
    await user.click(screen.getByRole("button", { name: "重试" }));

    await screen.findByLabelText(/语音合成播放器/);
    expect(calls("/api/speech")).toBe(2);
  });

  it("offers to synthesize again after a cancel", async () => {
    routes["/api/speech"] = pendingSpeech;
    const user = await renderApp();
    fireEvent.change(textEditor(), { target: { value: "Again" } });
    await user.click(screen.getByRole("button", { name: "合成语音" }));
    await user.click(await screen.findByRole("button", { name: "取消合成" }));

    await screen.findByText("已取消生成");
    routes["/api/speech"] = () => audio();
    await user.click(screen.getByRole("button", { name: "重新合成" }));
    await screen.findByLabelText(/语音合成播放器/);
    expect(calls("/api/speech")).toBe(2);
  });
});

describe("language hint", () => {
  const chinese = "今天天气很好，我们一起去公园散步吧。";

  it("offers the voice that speaks the text's language, and takes the change back", async () => {
    const user = await renderApp();
    await user.click(screen.getByRole("option", { name: /Jenny/ }));
    fireEvent.change(textEditor(), { target: { value: chinese } });

    await screen.findByText("文本像是中文，Jenny 说的是英语。", undefined, { timeout: 3000 });
    await user.click(screen.getByRole("button", { name: "改用 Xiaoxiao" }));
    expect(voiceList().getAttribute("data-value")).toBe("zh-CN-XiaoxiaoNeural");
    expect(screen.getByText("已改用 Xiaoxiao。")).toBeDefined();

    await user.click(screen.getByRole("button", { name: "撤销" }));
    expect(voiceList().getAttribute("data-value")).toBe("en-US-JennyNeural");
    // Undone on purpose: the hint does not come back for this text and voice.
    expect(screen.queryByText(/文本像是/)).toBeNull();
  });

  it("gives a Japanese voice short kanji the benefit of the doubt, and stays away once dismissed", async () => {
    const user = await renderApp();
    await user.click(screen.getByRole("option", { name: /Nanami/ }));
    // Sixteen Han characters could be Japanese kanji: no hint.
    fireEvent.change(textEditor(), { target: { value: chinese } });
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(screen.queryByText(/文本像是/)).toBeNull();

    // Twice as long, and still no kana: Chinese.
    fireEvent.change(textEditor(), { target: { value: `${chinese}${chinese}` } });
    await screen.findByText("文本像是中文，Nanami 说的是日语。", undefined, { timeout: 3000 });
    await user.click(screen.getByRole("button", { name: "不再提示" }));
    expect(screen.queryByText(/文本像是/)).toBeNull();

    fireEvent.change(textEditor(), { target: { value: `${chinese}${chinese}${chinese}` } });
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(screen.queryByText(/文本像是/)).toBeNull();
  });

  it("says nothing when the voice speaks the text's language", async () => {
    await renderApp();
    fireEvent.change(textEditor(), { target: { value: chinese } });
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(screen.queryByText(/文本像是/)).toBeNull();
  });
});

describe("text actions", () => {
  it("never waits for a confirmation: Ctrl+Z restores a cleared text", async () => {
    const user = await renderApp();
    await user.type(textEditor(), "Draft");
    await user.click(screen.getByRole("button", { name: "清空当前文本" }));
    expect(textEditor().value).toBe("");
    await waitFor(() => expect(screen.getByRole("button", { name: "撤销清空" })).toBeDefined());

    textEditor().focus();
    await user.keyboard("{Meta>}z{/Meta}");
    expect(textEditor().value).toBe("Draft");
  });

  it("undoes a clear with the shortcut while focus is still on the button", async () => {
    const user = await renderApp();
    await user.type(textEditor(), "Draft");
    const clear = screen.getByRole("button", { name: "清空当前文本" });
    await user.click(clear);
    expect(document.activeElement).toBe(clear);
    expect(clear.getAttribute("aria-keyshortcuts")).toBe("Control+Z Meta+Z");

    await user.keyboard("{Control>}z{/Control}");
    expect(textEditor().value).toBe("Draft");
    // Redo is the browser's own: Ctrl+Shift+Z is left alone.
    await user.click(clear);
    await user.keyboard("{Control>}{Shift>}z{/Shift}{/Control}");
    expect(textEditor().value).toBe("");
  });
});
