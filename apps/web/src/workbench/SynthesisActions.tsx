import type { RefObject } from "react";
import { useI18n } from "../i18n.js";
import type { useSynthesis } from "./useSynthesis.js";

export interface SynthesisActionsProps {
  readonly synthesis: ReturnType<typeof useSynthesis>;
  readonly canGenerate: boolean;
  readonly onGenerate: () => void;
  readonly cancelButtonRef?: RefObject<HTMLButtonElement | null>;
  readonly synthesizeButtonRef?: RefObject<HTMLButtonElement | null>;
}

/** The synthesize action, and cancel while it runs. Sits at the end of the text it submits. */
export function SynthesisActions({
  synthesis,
  canGenerate,
  onGenerate,
  cancelButtonRef,
  synthesizeButtonRef,
}: SynthesisActionsProps) {
  const { t } = useI18n();
  const { isGenerating } = synthesis;

  return (
    <div className="synthesis-actions action-buttons">
      {isGenerating && (
        <button
          ref={cancelButtonRef}
          type="button"
          className="btn btn-secondary"
          onClick={synthesis.cancel}
          onKeyDown={(e) => {
            // Focus moves here when a synthesis starts from the keyboard. An Enter still held
            // from starting it repeats, and must not cancel what it has just started.
            if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
          }}
          aria-label={t("取消合成")}
          aria-keyshortcuts="Escape"
        >
          {t("取消")}
        </button>
      )}
      <button
        ref={synthesizeButtonRef}
        type="button"
        className="btn btn-primary btn-synthesize"
        onClick={onGenerate}
        disabled={!canGenerate}
        aria-keyshortcuts="Control+Enter Meta+Enter"
      >
        {isGenerating ? t("正在合成...") : t("合成语音")}
      </button>
    </div>
  );
}
