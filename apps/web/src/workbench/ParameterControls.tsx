import { useId, useMemo } from "react";
import { useI18n } from "../i18n.js";
import { DEFAULT_WORKBENCH_PREFERENCES } from "../lib/preferences.js";
import { SegmentedControl, Slider } from "../ui/index.js";
import type { Quality, useSynthesisParameters } from "./useSynthesisParameters.js";

export interface ParameterControlsProps {
  readonly parameters: ReturnType<typeof useSynthesisParameters>;
}

const DEFAULTS = DEFAULT_WORKBENCH_PREFERENCES;

/**
 * Quality, speed, pitch and volume for the next synthesis. They stay usable while one runs:
 * the take records the settings it was made with.
 */
export function ParameterControls({ parameters }: ParameterControlsProps) {
  const { t } = useI18n();
  const titleId = useId();
  const speedSliderId = useId();
  const pitchSliderId = useId();
  const volumeSliderId = useId();
  const { quality, speed, pitchSemitones, volume, canUndoReset } = parameters;

  const qualityOptions = useMemo(
    () =>
      [
        { value: "standard", label: t("标准"), detail: "48 kbps" },
        { value: "high", label: t("高品质"), detail: "96 kbps" },
      ] as const satisfies readonly { value: Quality; label: string; detail: string }[],
    [t],
  );

  return (
    <section className="inspector-section delivery-section" aria-labelledby={titleId}>
      <div className="section-header">
        <h2 id={titleId} className="section-title">
          {t("表达")}
        </h2>
        {/* After a reset the same button offers it back, until a setting changes again. */}
        <button
          type="button"
          className={`btn-text btn-reset-params ${canUndoReset ? "is-undo" : ""}`}
          onClick={canUndoReset ? parameters.undoReset : parameters.resetAll}
          disabled={!canUndoReset && parameters.isAllDefault}
          aria-label={canUndoReset ? t("撤销恢复默认") : t("恢复默认参数")}
        >
          {canUndoReset ? t("撤销") : t("恢复默认")}
        </button>
        <span className="visually-hidden" role="status">
          {canUndoReset ? t("已恢复默认参数，可撤销。") : ""}
        </span>
      </div>

      <div className="delivery-row">
        <span className="control-label" aria-hidden="true">
          {t("音质")}
        </span>
        <SegmentedControl
          aria-label={t("音质")}
          value={quality}
          options={qualityOptions}
          onChange={parameters.setQuality}
        />
      </div>

      <Slider
        id={speedSliderId}
        label={t("语速")}
        value={speed}
        formattedValue={`${speed.toFixed(2)}×`}
        min={0.5}
        max={2.0}
        step={0.05}
        onChange={parameters.setSpeed}
        defaultValue={DEFAULTS.speed}
        resetAriaLabel={t("重置语速")}
      />

      <Slider
        id={pitchSliderId}
        label={t("音调")}
        value={pitchSemitones}
        formattedValue={t("{value} 半音", {
          value: pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones,
        })}
        min={-12}
        max={12}
        step={1}
        onChange={parameters.setPitchSemitones}
        defaultValue={DEFAULTS.pitchSemitones}
        resetAriaLabel={t("重置音调")}
      />

      <Slider
        id={volumeSliderId}
        label={t("音量")}
        value={volume}
        formattedValue={`${Math.round(volume * 100)}%`}
        min={0.0}
        max={1.0}
        step={0.05}
        onChange={parameters.setVolume}
        defaultValue={DEFAULTS.volume}
        resetAriaLabel={t("重置音量")}
      />
    </section>
  );
}
