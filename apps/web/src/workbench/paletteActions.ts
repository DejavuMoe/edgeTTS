import { LANGUAGE_OPTIONS, type MessageKey, type UiLocale } from "../i18n.js";
import type { PaletteAction } from "../lib/palette-search.js";
import { modifierShortcut } from "../lib/platform.js";
import type { Quality } from "./useSynthesisParameters.js";

type Translate = (key: MessageKey, values?: Record<string, string | number>) => string;

/** What the palette can act on, as the page stands when it opens. */
export interface PaletteContext {
  readonly t: Translate;
  readonly locale: UiLocale;
  readonly setLocale: (locale: UiLocale) => void;
  readonly synthesis: {
    readonly canGenerate: boolean;
    readonly isGenerating: boolean;
    readonly generate: () => void;
    readonly cancel: () => void;
    readonly hasTake: boolean;
    readonly togglePlayback: () => void;
    readonly canDownload: boolean;
    readonly download: () => void;
  };
  readonly voice: {
    readonly name: string | null;
    readonly canPreview: boolean;
    readonly isPreviewing: boolean;
    readonly togglePreview: () => void;
    readonly isFavorite: boolean;
    readonly toggleFavorite: () => void;
    readonly favoriteOnly: boolean;
    readonly canFilterFavorites: boolean;
    readonly setFavoriteOnly: (value: boolean) => void;
    readonly focusSearch: () => void;
  };
  readonly text: {
    readonly canImport: boolean;
    readonly importFile: () => void;
    readonly canClear: boolean;
    readonly clear: () => void;
    readonly canUndo: boolean;
    /** What undoing will put back: "Undo clear", "Undo import". */
    readonly undoLabel: string;
    readonly undo: () => void;
    readonly focus: () => void;
  };
  readonly settings: {
    readonly quality: Quality;
    readonly setQuality: (quality: Quality) => void;
    readonly canReset: boolean;
    readonly reset: () => void;
    readonly canUndoReset: boolean;
    readonly undoReset: () => void;
  };
  readonly openRepository: () => void;
}

/*
 * The words each action answers to besides its label, in every interface language and the
 * words people reach for, so the palette finds an action by what the user calls it.
 */
const KEYWORDS = {
  synthesize:
    "synthesize generate speak read aloud tts 合成 生成 朗读 转换 語音 合成する 読み上げ 生成する",
  cancel: "cancel stop abort 取消 停止 中止 キャンセル 止める",
  playback: "play pause resume listen take 播放 暂停 继续 聆听 暫停 再生 一時停止 聴く",
  download: "download save export mp3 file 下载 保存 导出 下載 匯出 ダウンロード 保存 書き出し",
  preview: "preview listen sample hear voice 试听 听 样本 試聽 試聴 サンプル",
  favorite: "favorite star bookmark save voice 收藏 星标 喜欢 お気に入り",
  import:
    "import open file txt upload load 导入 打开 文件 上传 匯入 開啟 檔案 読み込み 開く ファイル",
  clear: "clear delete erase empty remove text 清空 删除 清除 清空文本 刪除 消去 削除 クリア",
  undo: "undo restore revert back 撤销 恢复 还原 復原 元に戻す 取り消し",
  reset:
    "reset default restore settings speed pitch volume 恢复默认 重置 默认 還原 預設 リセット 既定",
  quality: "quality bitrate kbps hd high standard 音质 高品质 标准 音質 高音質 標準",
  language: "language locale interface ui translate 语言 界面 語言 介面 言語 表示",
  editText:
    "edit text write type input focus editor 编辑 文本 输入 写 編輯 文字 輸入 テキスト 入力 編集",
  searchVoices: "search find voice filter 搜索 查找 声音 筛选 搜尋 聲音 篩選 検索 音声 探す",
  favoritesOnly: "favorites only filter starred 只看收藏 收藏 筛选 篩選 お気に入り 絞り込み",
  repository: "github source code repository issues help 源代码 仓库 原始碼 ソース リポジトリ",
} as const;

/**
 * The palette's actions for the page as it stands: only what can be done now is offered, each
 * named for what it will do ("Pause the take", "Undo clear"), with its own shortcut beside it.
 */
export function buildPaletteActions(ctx: PaletteContext): PaletteAction[] {
  const { t, synthesis, voice, text, settings } = ctx;
  const actions: PaletteAction[] = [];
  const add = (
    when: boolean,
    id: string,
    label: string,
    keywords: string,
    run: () => void,
    shortcut?: string,
  ): void => {
    if (when) actions.push({ id, label, keywords, run, shortcut });
  };

  add(
    synthesis.canGenerate,
    "synthesize",
    t("合成语音"),
    KEYWORDS.synthesize,
    synthesis.generate,
    modifierShortcut("Enter"),
  );
  add(synthesis.isGenerating, "cancel", t("取消合成"), KEYWORDS.cancel, synthesis.cancel, "Esc");
  add(
    synthesis.hasTake,
    "playback",
    t("播放或暂停当前结果"),
    KEYWORDS.playback,
    synthesis.togglePlayback,
  );
  add(synthesis.canDownload, "download", t("下载 MP3"), KEYWORDS.download, synthesis.download);

  add(text.canUndo, "undo-text", text.undoLabel, KEYWORDS.undo, text.undo, modifierShortcut("Z"));
  add(true, "edit-text", t("编辑文本"), KEYWORDS.editText, text.focus);
  add(text.canImport, "import", t("导入 TXT 文件"), KEYWORDS.import, text.importFile);
  add(text.canClear, "clear", t("清空当前文本"), KEYWORDS.clear, text.clear);

  add(true, "search-voices", t("搜索声音"), KEYWORDS.searchVoices, voice.focusSearch, "/");
  if (voice.name) {
    add(
      voice.canPreview,
      "preview",
      voice.isPreviewing ? t("停止试听") : t("试听 {name}", { name: voice.name }),
      KEYWORDS.preview,
      voice.togglePreview,
    );
    add(
      true,
      "favorite",
      voice.isFavorite ? t("取消收藏当前声音") : t("收藏当前声音"),
      KEYWORDS.favorite,
      voice.toggleFavorite,
    );
  }
  add(
    voice.canFilterFavorites || voice.favoriteOnly,
    "favorites-only",
    voice.favoriteOnly ? t("显示全部声音") : t("只看收藏的声音"),
    KEYWORDS.favoritesOnly,
    () => voice.setFavoriteOnly(!voice.favoriteOnly),
  );

  const otherQuality: Quality = settings.quality === "high" ? "standard" : "high";
  add(
    true,
    "quality",
    t("音质：{value}", { value: t(otherQuality === "high" ? "高品质" : "标准") }),
    KEYWORDS.quality,
    () => settings.setQuality(otherQuality),
  );
  add(settings.canUndoReset, "undo-reset", t("撤销恢复默认"), KEYWORDS.undo, settings.undoReset);
  add(settings.canReset, "reset", t("恢复默认参数"), KEYWORDS.reset, settings.reset);

  for (const option of LANGUAGE_OPTIONS) {
    add(
      option.value !== ctx.locale,
      `language-${option.value}`,
      t("界面语言：{name}", { name: option.label }),
      `${KEYWORDS.language} ${option.value} ${option.label}`,
      () => ctx.setLocale(option.value),
    );
  }
  add(true, "repository", t("在 GitHub 查看源代码"), KEYWORDS.repository, ctx.openRepository);

  return actions;
}
