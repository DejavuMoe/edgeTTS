import { useCallback, useEffect, useRef, useState } from "react";
import type { VoiceDto } from "@edgetts/shared";
import { ApiHttpError, fetchHealth, fetchVoices } from "../api/client.js";
import type { MessageKey } from "../i18n.js";
import { resolveEffectiveVoiceId } from "../lib/preferences.js";

export type ApiStatus = "loading" | "healthy" | "unavailable" | "offline";

/**
 * Whether the voice list can show voices yet: `loading` until the first catalog request or
 * an unlock settles, `locked` while an API key is needed first, else `ready`.
 */
export type CatalogStatus = "loading" | "locked" | "ready";

export const MIN_API_KEY_LENGTH = 16;

/**
 * The health shown is checked again when the page comes back into view after this long, so a
 * tab left open overnight does not keep claiming a server that has since gone away.
 */
export const HEALTH_REVALIDATE_MS = 60_000;

export function isValidApiKeyFormat(key: string): boolean {
  return key.length >= MIN_API_KEY_LENGTH && !/\s/.test(key);
}

/** The browser knows it has no network; a request failing then is not the server's fault. */
function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/**
 * Server health, the voice catalog, the selected voice and API key authentication.
 * The API key lives only in a ref: it is never rendered, persisted or placed in state.
 *
 * Health is checked on load, again when the network returns, and when the page is shown after
 * a while. A catalog that failed to load can be retried, and is retried by itself when the
 * network returns.
 */
export function useWorkbenchConnection(preferredVoiceId: string) {
  const savedVoiceIdRef = useRef<string>(preferredVoiceId);
  const apiKeyRef = useRef<string | null>(null);

  const [apiStatus, setApiStatus] = useState<ApiStatus>("loading");
  const [voices, setVoices] = useState<readonly VoiceDto[]>([]);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>("");
  const [voiceError, setVoiceError] = useState<MessageKey | null>(null);
  const [isLoadingVoices, setIsLoadingVoices] = useState<boolean>(true);

  const [authRequired, setAuthRequired] = useState<boolean>(false);
  const [authKeyInput, setAuthKeyInput] = useState<string>("");
  const [authError, setAuthError] = useState<MessageKey | null>(null);
  const [isUnlocking, setIsUnlocking] = useState<boolean>(false);

  const healthRequestRef = useRef<AbortController | null>(null);
  const catalogRequestRef = useRef<AbortController | null>(null);
  const lastHealthCheckRef = useRef<number>(0);

  // Stable: uses only state setters and a ref, so the mount effect below runs once.
  const applyVoices = useCallback((voiceList: readonly VoiceDto[]): void => {
    setVoices(voiceList);
    setVoiceError(null);
    const targetId = resolveEffectiveVoiceId(voiceList, savedVoiceIdRef.current);
    setSelectedVoiceId(targetId);
    if (targetId) {
      savedVoiceIdRef.current = targetId;
    }
  }, []);

  /** Asks for health again; an answer to an earlier, superseded check is ignored. */
  const checkHealth = useCallback((): void => {
    healthRequestRef.current?.abort();
    const controller = new AbortController();
    healthRequestRef.current = controller;
    lastHealthCheckRef.current = Date.now();
    fetchHealth(controller.signal).then(
      (health) => {
        if (!controller.signal.aborted) {
          setApiStatus(health.status === "ok" ? "healthy" : "unavailable");
        }
      },
      () => {
        if (!controller.signal.aborted) setApiStatus(isOffline() ? "offline" : "unavailable");
      },
    );
  }, []);

  /** Loads the voice catalog, with the API key when one has been given. */
  const loadCatalog = useCallback((): void => {
    catalogRequestRef.current?.abort();
    const controller = new AbortController();
    catalogRequestRef.current = controller;
    setIsLoadingVoices(true);
    setVoiceError(null);
    fetchVoices(apiKeyRef.current ?? undefined, controller.signal).then(
      (voiceList) => {
        if (controller.signal.aborted) return;
        setIsLoadingVoices(false);
        setAuthRequired(false);
        applyVoices(voiceList);
      },
      (err: unknown) => {
        if (controller.signal.aborted) return;
        setIsLoadingVoices(false);
        if (err instanceof ApiHttpError && err.status === 401) {
          apiKeyRef.current = null;
          setAuthRequired(true);
          setVoiceError(null);
        } else {
          setVoiceError(isOffline() ? "网络已断开，恢复连接后会自动重试" : "无法加载语音列表");
        }
      },
    );
  }, [applyVoices]);

  // Initial load: health and voices are independent so a slow health probe cannot block unlocking.
  useEffect(() => {
    checkHealth();
    loadCatalog();
    return () => {
      healthRequestRef.current?.abort();
      catalogRequestRef.current?.abort();
    };
  }, [checkHealth, loadCatalog]);

  // The network going and coming back, and the page shown again after a while.
  const catalogFailed = voiceError !== null;
  useEffect(() => {
    const handleOffline = (): void => setApiStatus("offline");
    const handleOnline = (): void => {
      checkHealth();
      if (catalogFailed) loadCatalog();
    };
    const handleVisibility = (): void => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastHealthCheckRef.current > HEALTH_REVALIDATE_MS
      ) {
        checkHealth();
      }
    };
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [catalogFailed, checkHealth, loadCatalog]);

  const unlock = async (): Promise<void> => {
    if (!authKeyInput || isUnlocking) {
      return;
    }

    if (!isValidApiKeyFormat(authKeyInput)) {
      setAuthError("API Key 格式无效");
      return;
    }

    setIsUnlocking(true);
    setAuthError(null);

    try {
      const voiceList = await fetchVoices(authKeyInput);
      apiKeyRef.current = authKeyInput;
      setAuthKeyInput("");
      setAuthRequired(false);
      setAuthError(null);
      applyVoices(voiceList);
    } catch (err: unknown) {
      apiKeyRef.current = null;
      if (err instanceof ApiHttpError && err.status === 401) {
        setAuthError("API Key 无效");
      } else {
        setAuthError("网络请求失败");
      }
    } finally {
      setIsUnlocking(false);
    }
  };

  // Stable, so the memoized voice list does not re-render when anything else changes.
  const selectVoice = useCallback((voiceId: string): void => {
    setSelectedVoiceId(voiceId);
    savedVoiceIdRef.current = voiceId;
  }, []);

  /** Forgets the key after the server rejected it and asks the user to unlock again. */
  const requireReauthentication = (): void => {
    apiKeyRef.current = null;
    setAuthRequired(true);
  };

  const catalogStatus: CatalogStatus =
    voices.length > 0
      ? "ready"
      : isLoadingVoices || isUnlocking
        ? "loading"
        : authRequired
          ? "locked"
          : "ready";

  return {
    apiStatus,
    voices,
    voiceError,
    catalogStatus,
    selectedVoiceId,
    selectVoice,
    /** Tries the voice catalog again after it failed to load. */
    retryCatalog: loadCatalog,
    getApiKey: () => apiKeyRef.current ?? undefined,
    requireReauthentication,
    auth: {
      required: authRequired,
      keyInput: authKeyInput,
      setKeyInput: setAuthKeyInput,
      error: authError,
      isUnlocking,
      unlock,
    },
  };
}
