import { describe, expect, it } from "vitest";
import type { VoiceDto } from "@edgetts/shared";
import { rankActions, rankVoices, type PaletteAction } from "../../src/lib/palette-search.js";

function action(id: string, label: string, keywords = ""): PaletteAction {
  return { id, label, keywords, run: () => undefined };
}

const ids = (actions: readonly PaletteAction[]) => actions.map((a) => a.id);

describe("rankActions", () => {
  const actions = [
    action("play", "Play", "preview listen"),
    action("stop", "Stop preview"),
    action("preview", "Preview voice", "listen"),
    action("download", "下载 MP3", "download export save"),
  ];

  it("keeps every action in its own order when nothing is typed", () => {
    expect(ids(rankActions(actions, ""))).toEqual(["play", "stop", "preview", "download"]);
    expect(ids(rankActions(actions, "   "))).toEqual(["play", "stop", "preview", "download"]);
  });

  it("ranks a label that starts with the query, then one containing it, then keywords", () => {
    expect(ids(rankActions(actions, "preview"))).toEqual(["preview", "stop", "play"]);
  });

  it("needs every word, from the label or the keywords", () => {
    expect(ids(rankActions(actions, "save mp3"))).toEqual(["download"]);
    expect(ids(rankActions(actions, "save voice"))).toEqual([]);
  });

  it("ignores case and full-width forms", () => {
    expect(ids(rankActions(actions, "ＥＸＰＯＲＴ"))).toEqual(["download"]);
    expect(ids(rankActions(actions, "下载"))).toEqual(["download"]);
  });
});

describe("rankVoices", () => {
  const voice = (name: string, locale = "zh-CN"): VoiceDto => ({
    id: `${locale}-${name}Neural`,
    displayName: `Microsoft ${name}`,
    locale,
    gender: "Female",
  });
  const voices = [voice("Yunxi"), voice("Xiaoxiao"), voice("Xiaoyi"), voice("Jenny", "en-US")];
  const names = (list: readonly VoiceDto[]) => list.map((v) => v.displayName);

  it("lists nothing until something is typed", () => {
    expect(rankVoices(voices, "", "zh-CN")).toEqual([]);
  });

  it("puts names that start with the query before names that only contain it", () => {
    expect(names(rankVoices(voices, "xi", "zh-CN"))).toEqual([
      "Microsoft Xiaoxiao",
      "Microsoft Xiaoyi",
      "Microsoft Yunxi",
    ]);
  });

  it("matches like the voice search, and stops at the limit", () => {
    expect(names(rankVoices(voices, "jenny", "zh-CN"))).toEqual(["Microsoft Jenny"]);
    expect(rankVoices(voices, "xi", "zh-CN", 2)).toHaveLength(2);
  });
});
