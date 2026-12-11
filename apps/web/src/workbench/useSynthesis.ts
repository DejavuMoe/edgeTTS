import { useCallback, useEffect, useReducer, useRef } from "react";
import type { NativeSpeechRequest } from "@edgetts/shared";
import { synthesizeSpeech } from "../api/client.js";
import { StreamPlaybackController } from "../audio/stream-controller.js";
import type { MessageKey } from "../i18n.js";
import {
  createCompletedResultMeta,
  type CompletedResultMeta,
  type GenerationSnapshot,
} from "../lib/result-metadata.js";
import { AUDIO_BYTES_PER_SECOND, estimateSpeechSeconds } from "../lib/speech-estimate.js";
import { parseSynthesisPlanHeaders } from "../lib/synthesis-telemetry.js";
import { INITIAL_SYNTHESIS_STATE, synthesisReducer } from "./synthesis-state.js";

export interface SynthesisOptions {
  readonly getApiKey: () => string | undefined;
  /** Called when the server rejects the API key during synthesis. */
  readonly onUnauthorized: () => void;
  /** Called with each take's complete audio when it has all arrived. */
  readonly onTakeReady?: (audio: Blob, result: CompletedResultMeta) => void;
}

/** What a synthesis the user cancelled reports, said calmly rather than as an error. */
export const CANCELLED_MESSAGE: MessageKey = "已取消生成";

const HTTP_ERROR_MESSAGES: Readonly<Record<number, MessageKey>> = {
  400: "输入参数有误",
  401: "API Key 已失效或未提供，请重新验证",
  429: "Too many speech requests",
  503: "服务当前繁忙",
};

/** What to tell the user when the speech service answers with this HTTP status. */
export function speechErrorMessage(status: number): MessageKey {
  return HTTP_ERROR_MESSAGES[status] ?? "语音服务暂时不可用";
}

/**
 * Runs one synthesis at a time. Every generation gets an id: callbacks from a superseded,
 * cancelled or unmounted generation are ignored.
 */
export function useSynthesis({ getApiKey, onUnauthorized, onTakeReady }: SynthesisOptions) {
  const [state, dispatch] = useReducer(synthesisReducer, INITIAL_SYNTHESIS_STATE);
  const generationIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playbackRestoreRef = useRef<{
    mediaUrl: string;
    generation: number;
    currentTime: number;
    paused: boolean;
  } | null>(null);
  const streamControllerRef = useRef<StreamPlaybackController | null>(null);
  streamControllerRef.current ??= new StreamPlaybackController();

  // Cleanup stream controller and abort controller on unmount
  useEffect(() => {
    return () => {
      // Generation counter, not a DOM ref: unmount must invalidate the latest synthesis.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++generationIdRef.current;
      streamControllerRef.current?.cleanup();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, []);

  const generate = async (
    request: NativeSpeechRequest,
    snapshot: GenerationSnapshot,
  ): Promise<void> => {
    // Cancel prior request if any
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    const currentGen = ++generationIdRef.current;
    const isCurrent = () => generationIdRef.current === currentGen;
    playbackRestoreRef.current = null;

    // Clean up previous playback stream, download URL, and completed metadata
    streamControllerRef.current?.cleanup();
    const expectedSeconds = estimateSpeechSeconds(request.input, request.speed ?? 1);
    dispatch({
      type: "started",
      expected: {
        bytesPerSecond: AUDIO_BYTES_PER_SECOND[request.quality ?? "standard"],
        expectedSeconds: expectedSeconds > 0 ? expectedSeconds : null,
      },
    });

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await synthesizeSpeech(request, controller.signal, getApiKey());
      if (!isCurrent()) {
        return;
      }

      if (!response.ok) {
        if (response.status === 401) onUnauthorized();
        dispatch({ type: "rejected", error: speechErrorMessage(response.status) });
        return;
      }

      const plan = parseSynthesisPlanHeaders(response.headers);
      dispatch({ type: "planned", plan });

      let latestBytesReceived = 0;
      let previewUrl: string | null = null;

      // Stream playback via MediaSource or Blob fallback
      await streamControllerRef.current?.startStream(response, controller.signal, {
        onStreamReady: (mediaUrl: string) => {
          if (!isCurrent()) return;
          const audio = audioRef.current;
          if (previewUrl && audio?.getAttribute("src") === previewUrl) {
            playbackRestoreRef.current = {
              mediaUrl,
              generation: currentGen,
              currentTime: audio.currentTime,
              paused: audio.paused,
            };
          }
          previewUrl = mediaUrl;
          dispatch({ type: "streamReady", mediaUrl });
        },
        onProgress: (bytesReceived: number) => {
          if (!isCurrent()) return;
          latestBytesReceived = bytesReceived;
          dispatch({ type: "progressed", bytesReceived });
        },
        onDownloadReady: (downloadUrl: string, audio: Blob) => {
          if (!isCurrent()) return;
          const result = createCompletedResultMeta({
            ...snapshot,
            segmentCount: plan.segmentCount,
            audioBytes: latestBytesReceived,
          });
          dispatch({ type: "downloadReady", downloadUrl, result });
          onTakeReady?.(audio, result);
        },
        onError: () => {
          if (isCurrent()) dispatch({ type: "aborted", error: "语音服务暂时不可用" });
        },
        onFinish: () => {
          if (isCurrent()) dispatch({ type: "finished" });
        },
      });
    } catch (err: unknown) {
      if (!isCurrent()) {
        return;
      }
      const aborted = err instanceof Error && err.name === "AbortError";
      dispatch({ type: "rejected", error: aborted ? CANCELLED_MESSAGE : "网络请求失败" });
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  };

  useEffect(() => {
    const audio = audioRef.current;
    if (!state.audioSrc || !audio) return;
    const restore = playbackRestoreRef.current;
    playbackRestoreRef.current = null;
    if (restore?.mediaUrl === state.audioSrc) {
      const restorePlayback = () => {
        if (
          generationIdRef.current !== restore.generation ||
          audioRef.current !== audio ||
          audio.currentSrc !== restore.mediaUrl
        )
          return;
        audio.removeEventListener("loadedmetadata", restorePlayback);
        audio.currentTime = restore.currentTime;
        if (!restore.paused) void audio.play().catch(() => {});
      };
      audio.addEventListener("loadedmetadata", restorePlayback);
      if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) restorePlayback();
      return () => audio.removeEventListener("loadedmetadata", restorePlayback);
    }
    void audio.play().catch(() => {
      // Autoplay policy prevented playback; user can use the visible controls.
    });
  }, [state.audioSrc]);

  const cancel = useCallback((): void => {
    ++generationIdRef.current;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    streamControllerRef.current?.cancel();
    dispatch({ type: "aborted", error: CANCELLED_MESSAGE });
  }, []);

  // Global Escape shortcut to cancel active synthesis
  useEffect(() => {
    if (!state.isGenerating) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        cancel();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [state.isGenerating, cancel]);

  return { ...state, audioRef, generate, cancel };
}
