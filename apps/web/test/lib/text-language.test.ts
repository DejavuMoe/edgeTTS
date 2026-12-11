import { describe, expect, it } from "vitest";
import type { VoiceDto } from "@edgetts/shared";
import {
  detectTextLanguage,
  isMultilingualVoice,
  suggestVoiceFor,
  voiceLanguage,
  voiceMismatchesText,
} from "../../src/lib/text-language.js";

function voice(id: string, locale: string): VoiceDto {
  return { id, displayName: `Microsoft ${id}`, locale, gender: "Female" };
}

describe("detectTextLanguage", () => {
  it("names Chinese for Han text and Japanese once kana write alongside it", () => {
    expect(detectTextLanguage("今天天气很好，我们去公园散步吧。")?.language).toBe("zh");
    expect(detectTextLanguage("今日はいい天気ですね。公園を散歩しましょう。")?.language).toBe("ja");
    expect(detectTextLanguage("東京に行きます")?.language).toBe("ja");
    // Kanji alone cannot be told from Chinese.
    expect(detectTextLanguage("東京都庁舎")?.language).toBe("zh");
  });

  it("lets Cantonese and Wu voices read Chinese text too", () => {
    expect(detectTextLanguage("今天天气很好")?.voiceLanguages).toEqual(["zh", "yue", "wuu"]);
  });

  it("names scripts that belong to one language", () => {
    expect(detectTextLanguage("안녕하세요, 반갑습니다")?.language).toBe("ko");
    expect(detectTextLanguage("สวัสดีครับ ยินดีต้อนรับ")?.language).toBe("th");
    expect(detectTextLanguage("Καλημέρα σας")?.language).toBe("el");
  });

  it("never guesses for scripts that many languages share", () => {
    expect(detectTextLanguage("The quick brown fox jumps over the lazy dog")).toBeNull();
    expect(detectTextLanguage("Привет, как дела?")).toBeNull();
    expect(detectTextLanguage("مرحبا بالعالم")).toBeNull();
    expect(detectTextLanguage("नमस्ते दुनिया")).toBeNull();
  });

  it("says nothing about a few letters, such as a name quoted in other text", () => {
    expect(detectTextLanguage("Hello 世界, how are you?")).toBeNull();
    expect(detectTextLanguage("")).toBeNull();
    expect(detectTextLanguage("12345 !!! ...")).toBeNull();
  });

  it("keeps a language already named down to a lower share, so the hint does not flicker", () => {
    // Five Han among 25 letters: 20%, under the share that names a language, over the one
    // that keeps it.
    const mixed = "abcdefghijklmnopqrst 你好世界们";
    expect(detectTextLanguage(mixed)).toBeNull();
    expect(detectTextLanguage(mixed, "zh")?.language).toBe("zh");
    // Under the share that keeps it, it goes.
    const mostlyLatin = "abcdefghijklmnopqrstuvwxyzabcd 你好世界";
    expect(detectTextLanguage(mostlyLatin, "zh")).toBeNull();
  });

  it("judges a long text by its start", () => {
    const text = `${"中".repeat(4000)}${"a".repeat(20000)}`;
    expect(detectTextLanguage(text)?.language).toBe("zh");
  });
});

describe("voice languages", () => {
  it("reads the language from the locale and knows multilingual voices", () => {
    expect(voiceLanguage(voice("zh-CN-XiaoxiaoNeural", "zh-CN"))).toBe("zh");
    expect(voiceLanguage(voice("yue-CN-XiaoMinNeural", "yue-CN"))).toBe("yue");
    expect(isMultilingualVoice(voice("en-US-AvaMultilingualNeural", "en-US"))).toBe(true);
    expect(isMultilingualVoice(voice("en-US-JennyNeural", "en-US"))).toBe(false);
  });
});

describe("voiceMismatchesText", () => {
  const chinese = detectTextLanguage("今天天气很好，我们去公园散步吧。")!;
  const japanese = detectTextLanguage("今日はいい天気ですね。")!;

  it("flags a voice of another language", () => {
    expect(voiceMismatchesText(voice("en-US-JennyNeural", "en-US"), chinese, "今天天气")).toBe(
      true,
    );
    expect(voiceMismatchesText(voice("zh-CN-XiaoxiaoNeural", "zh-CN"), japanese, "今日は")).toBe(
      true,
    );
  });

  it("accepts every voice that reads the language, and multilingual voices", () => {
    expect(voiceMismatchesText(voice("zh-TW-HsiaoChenNeural", "zh-TW"), chinese, "今天")).toBe(
      false,
    );
    expect(voiceMismatchesText(voice("yue-CN-XiaoMinNeural", "yue-CN"), chinese, "今天")).toBe(
      false,
    );
    expect(
      voiceMismatchesText(voice("en-US-AvaMultilingualNeural", "en-US"), chinese, "今天"),
    ).toBe(false);
  });

  it("gives a Japanese voice short kanji-only text the benefit of the doubt", () => {
    const nanami = voice("ja-JP-NanamiNeural", "ja-JP");
    expect(voiceMismatchesText(nanami, chinese, "東京都庁舎")).toBe(false);
    expect(voiceMismatchesText(nanami, chinese, "今天天气很好我们一起去公园散步然后去吃饭吧")).toBe(
      true,
    );
  });
});

describe("suggestVoiceFor", () => {
  const chinese = detectTextLanguage("今天天气很好，我们去公园散步吧。")!;
  const voices = [
    voice("en-US-AvaMultilingualNeural", "en-US"),
    voice("zh-CN-XiaoxiaoNeural", "zh-CN"),
    voice("zh-CN-YunxiNeural", "zh-CN"),
    voice("yue-CN-XiaoMinNeural", "yue-CN"),
  ];

  it("offers a favorite that reads the text first", () => {
    expect(suggestVoiceFor(chinese, voices, new Set(["zh-CN-YunxiNeural"]))?.id).toBe(
      "zh-CN-YunxiNeural",
    );
  });

  it("else the first voice of the usual language, in catalog order", () => {
    expect(suggestVoiceFor(chinese, voices, new Set())?.id).toBe("zh-CN-XiaoxiaoNeural");
    expect(suggestVoiceFor(chinese, voices.slice(3), new Set())?.id).toBe("yue-CN-XiaoMinNeural");
  });

  it("offers nothing when no voice reads the text", () => {
    expect(suggestVoiceFor(chinese, voices.slice(0, 1), new Set())).toBeNull();
  });
});
