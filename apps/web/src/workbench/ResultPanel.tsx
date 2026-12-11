import { usesManagedMediaSource } from "../audio/stream-controller.js";
import { useWaveform } from "../audio/useWaveform.js";
import { MAX_WAVEFORM_SOURCE_BYTES } from "../audio/waveform.js";
import { useI18n } from "../i18n.js";
import { formatResultMetadataDisplay, formatResultSummary } from "../lib/result-metadata.js";
import {
  formatGeneratingPhaseText,
  formatGeneratingProgressText,
  STATUS_SEPARATOR,
} from "../lib/synthesis-telemetry.js";
import { shortVoiceName } from "../lib/voice-names.js";
import { AudioPlayer } from "../ui/index.js";
import type { RefObject } from "react";
import type { MessageKey } from "../i18n.js";
import { RecentTakes } from "./RecentTakes.js";
import type { RecentTake } from "./useRecentTakes.js";
import type { SidePlayer } from "./useSidePlayer.js";
import { CANCELLED_MESSAGE, type useSynthesis } from "./useSynthesis.js";

/** Bars of the "voice forming" animation shown until the first audio arrives. */
const LIVE_BARS = 160;

/**
 * Failures that the same request would meet again: the input was rejected, or the key, whose
 * card already asks for a new one. Anything else may well work a moment later.
 */
const NOT_RETRYABLE: ReadonlySet<MessageKey> = new Set<MessageKey>([
  "输入参数有误",
  "API Key 已失效或未提供，请重新验证",
]);

export interface ResultPanelProps {
  readonly synthesis: ReturnType<typeof useSynthesis>;
  /** The take's play button, where focus goes when a synthesis finishes. */
  readonly playButtonRef?: RefObject<HTMLButtonElement | null>;
  /** The last few completed takes, newest first; the current one among them. */
  readonly takes?: readonly RecentTake[];
  /** Plays the earlier takes beside the current one. */
  readonly sidePlayer?: SidePlayer;
  /** Synthesizes again with the current text and settings, offered after a failure or cancel. */
  readonly onRetry?: (() => void) | undefined;
}

/**
 * What the synthesize action produced, directly below the text it was made from: progress
 * while it runs, then the take as a playable track with its voice, settings and download.
 * Before the first synthesis there is nothing to show, so the panel takes no space.
 */
export function ResultPanel({
  synthesis,
  playButtonRef,
  takes = [],
  sidePlayer,
  onRetry,
}: ResultPanelProps) {
  const { locale, t } = useI18n();
  const { isGenerating, telemetry, error, audioSrc, downloadUrl, completedResult } = synthesis;
  const peaks = useWaveform(
    completedResult && (completedResult.audioBytes ?? 0) <= MAX_WAVEFORM_SOURCE_BYTES
      ? downloadUrl
      : null,
  );

  const progressText = telemetry && formatGeneratingProgressText(telemetry, locale);
  // The status line announces itself only when the stage changes; nothing marks the end of a
  // synthesis there, because the line goes away. This region is always present, so a finished
  // take is announced: cancellation and failure already are, by their own notices.
  const announcement = !isGenerating && completedResult && !error ? t("合成完成，可以播放") : "";
  // A cancel is the user's own doing: said calmly, not raised as an error.
  const cancelled = error === CANCELLED_MESSAGE;
  const retry = error && onRetry && !NOT_RETRYABLE.has(error) ? onRetry : undefined;
  // The current take is the player's; the list holds the ones before it.
  const earlierTakes = sidePlayer ? takes.filter((take) => take.result !== completedResult) : [];
  const hasContent = isGenerating || error !== null || audioSrc !== null || earlierTakes.length > 0;

  return (
    <>
      <span className="visually-hidden" role="status">
        {announcement}
      </span>
      {hasContent && (
        <section
          className="result"
          aria-label={t("合成结果播放")}
          data-state={
            isGenerating ? "generating" : audioSrc ? "ready" : error ? "error" : "earlier"
          }
        >
          <h2 className="visually-hidden">{t("合成结果")}</h2>

          {isGenerating && telemetry && (
            <span className="result-status" role="status" aria-label={t("合成状态")}>
              <span className="live-dot" aria-hidden="true" />
              {/* One run of text, so a long line wraps as a sentence beside the dot. */}
              <span className="result-status-text">
                {formatGeneratingPhaseText(telemetry, locale)}
                {/* The amount received ticks up every second or so: shown, never read out. */}
                {progressText && (
                  <span aria-hidden="true">{`${STATUS_SEPARATOR}${progressText}`}</span>
                )}
              </span>
            </span>
          )}

          {isGenerating && !audioSrc && (
            <div className="result-live" aria-hidden="true">
              {Array.from({ length: LIVE_BARS }, (_, index) => (
                <span key={index} style={{ animationDelay: `${((index * 7) % 13) * -95}ms` }} />
              ))}
            </div>
          )}

          {/* The message alone is the live region: the way to try again is not read out with it. */}
          {error && cancelled && (
            <div className="result-notice">
              <span role="status">{t(error)}</span>
              {retry && (
                <button type="button" className="btn-text" onClick={retry}>
                  {t("重新合成")}
                </button>
              )}
            </div>
          )}

          {error && !cancelled && (
            <div className="inline-alert generation-error">
              <span role="alert">{t(error)}</span>
              {retry && (
                <button type="button" className="btn-text inline-alert-action" onClick={retry}>
                  {t("重试")}
                </button>
              )}
            </div>
          )}

          {audioSrc && (
            <AudioPlayer
              ref={synthesis.audioRef}
              playButtonRef={playButtonRef}
              src={audioSrc}
              downloadUrl={downloadUrl}
              downloadFilename={completedResult?.filename}
              aria-label={t("语音合成播放器")}
              className="result-track"
              peaks={peaks}
              live={isGenerating}
              expectedDuration={telemetry?.expectedSeconds}
              disableRemotePlayback={usesManagedMediaSource()}
            >
              {completedResult && (
                <div
                  className="result-metadata"
                  aria-label={t("音频生成信息")}
                  title={formatResultMetadataDisplay(completedResult, locale)}
                >
                  <span className="result-voice">
                    {shortVoiceName({ displayName: completedResult.voiceDisplayName })}
                  </span>{" "}
                  <span className="result-summary">
                    {formatResultSummary(completedResult, locale)}
                  </span>
                </div>
              )}
            </AudioPlayer>
          )}

          {sidePlayer && <RecentTakes takes={earlierTakes} player={sidePlayer} />}
        </section>
      )}
    </>
  );
}
