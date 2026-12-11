import { useEffect, useMemo, useRef, useState } from "react";
import { I18nProvider, useI18n } from "./i18n.js";
import type { PaletteAction } from "./lib/palette-search.js";
import { loadWorkbenchPreferences, type WorkbenchPreferencesV1 } from "./lib/preferences.js";
import { shortVoiceName } from "./lib/voice-names.js";
import { AuthCard } from "./workbench/AuthCard.js";
import { CommandPalette } from "./workbench/CommandPalette.js";
import { CurrentVoiceButton } from "./workbench/CurrentVoiceButton.js";
import { EditorPanel } from "./workbench/EditorPanel.js";
import { LanguageHintNotice } from "./workbench/LanguageHintNotice.js";
import { buildPaletteActions } from "./workbench/paletteActions.js";
import { ParameterControls } from "./workbench/ParameterControls.js";
import { ResultPanel } from "./workbench/ResultPanel.js";
import { SynthesisActions } from "./workbench/SynthesisActions.js";
import { useGenerateShortcut } from "./workbench/useGenerateShortcut.js";
import { useLanguageHint } from "./workbench/useLanguageHint.js";
import { useRecentTakes } from "./workbench/useRecentTakes.js";
import { useSidePlayer } from "./workbench/useSidePlayer.js";
import { useSynthesis } from "./workbench/useSynthesis.js";
import { useSynthesisFocus } from "./workbench/useSynthesisFocus.js";
import { useSynthesisParameters } from "./workbench/useSynthesisParameters.js";
import { useTextDocument } from "./workbench/useTextDocument.js";
import { useVoiceFilters } from "./workbench/useVoiceFilters.js";
import { useVoicePreview } from "./workbench/useVoicePreview.js";
import { useWorkbenchConnection } from "./workbench/useWorkbenchConnection.js";
import { useWorkbenchShortcuts } from "./workbench/useWorkbenchShortcuts.js";
import { VoicePicker } from "./workbench/VoicePicker.js";
import { REPOSITORY_URL, WorkbenchHeader } from "./workbench/WorkbenchHeader.js";
import "./styles/index.css";

export { isValidApiKeyFormat, MIN_API_KEY_LENGTH } from "./workbench/useWorkbenchConnection.js";

const NO_ACTIONS: readonly PaletteAction[] = [];

export function App() {
  return (
    <I18nProvider>
      <Workbench />
    </I18nProvider>
  );
}

function Workbench() {
  const { locale, setLocale, t } = useI18n();
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const synthesizeButtonRef = useRef<HTMLButtonElement>(null);
  const playButtonRef = useRef<HTMLButtonElement>(null);
  const voicePickerRef = useRef<HTMLElement>(null);
  const voiceSearchRef = useRef<HTMLInputElement>(null);
  const voiceListRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const apiKeyInputRef = useRef<HTMLInputElement>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  // Synchronous preference hydration on initial render
  const [initialPreferences] = useState<WorkbenchPreferencesV1>(() => loadWorkbenchPreferences());

  const connection = useWorkbenchConnection(initialPreferences.voiceId);
  const { voices, selectedVoiceId, auth } = connection;
  const filters = useVoiceFilters(voices, selectedVoiceId, locale, t);
  const parameters = useSynthesisParameters(initialPreferences, selectedVoiceId);
  const textDocument = useTextDocument();
  const sidePlayer = useSidePlayer();
  const recentTakes = useRecentTakes();
  const synthesis = useSynthesis({
    getApiKey: connection.getApiKey,
    onUnauthorized: connection.requireReauthentication,
    onTakeReady: recentTakes.add,
  });
  const selectedVoice = voices.find((v) => v.id === selectedVoiceId);
  const preview = useVoicePreview({
    voice: selectedVoice,
    settings: {
      speed: parameters.speed,
      pitchSemitones: parameters.pitchSemitones,
      volume: parameters.volume,
    },
    player: sidePlayer,
    getApiKey: connection.getApiKey,
    onUnauthorized: connection.requireReauthentication,
  });
  const languageHint = useLanguageHint({
    text: textDocument.text,
    voice: selectedVoice,
    voices,
    favoriteIds: filters.favoriteIds,
    uiLocale: locale,
    selectVoice: connection.selectVoice,
  });

  // An earlier take that leaves the list stops playing with it.
  const { playingId: sidePlayingId, stop: stopSidePlayer } = sidePlayer;
  useEffect(() => {
    if (
      sidePlayingId?.startsWith("take:") &&
      !recentTakes.takes.some((take) => take.id === sidePlayingId)
    ) {
      stopSidePlayer(sidePlayingId);
    }
  }, [recentTakes.takes, sidePlayingId, stopSidePlayer]);
  const { isGenerating } = synthesis;
  useSynthesisFocus(isGenerating, synthesis.audioSrc !== null, {
    cancel: cancelButtonRef,
    synthesize: synthesizeButtonRef,
    play: playButtonRef,
  });

  const canGenerate =
    !isGenerating &&
    !textDocument.isImporting &&
    !textDocument.isEmpty &&
    !textDocument.isOverLimit &&
    Boolean(selectedVoiceId) &&
    !auth.required;

  const handleGenerate = (): void => {
    if (!canGenerate) {
      return;
    }
    const { quality, speed, pitchSemitones, volume } = parameters;
    const voiceDisplayName = selectedVoice?.displayName ?? selectedVoiceId;
    void synthesis.generate(
      { input: textDocument.text, voice: selectedVoiceId, quality, speed, pitchSemitones, volume },
      { voiceId: selectedVoiceId, voiceDisplayName, quality, speed, pitchSemitones, volume },
    );
  };

  // A shortcut that cannot synthesize yet goes to what is missing: the key, or the text.
  useGenerateShortcut(() => {
    if (canGenerate) handleGenerate();
    else if (auth.required) apiKeyInputRef.current?.focus();
    else if (!isGenerating && textDocument.isEmpty) textareaRef.current?.focus();
  });

  /** Brings the voice picker into view with focus in the voice list, ready to choose. */
  const showVoicePicker = (): void => {
    const picker = voicePickerRef.current;
    if (!picker) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    picker.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
    picker.querySelector<HTMLElement>('[role="listbox"]')?.focus({ preventScroll: true });
  };

  /** The voice search, or the list while there is nothing to search yet. */
  const focusVoiceSearch = (): void => {
    const search = voiceSearchRef.current;
    if (search && !search.disabled) {
      search.focus();
      search.select();
    } else {
      voiceListRef.current?.focus();
    }
  };

  useWorkbenchShortcuts({
    onTogglePalette: () => setPaletteOpen((open) => !open),
    onFocusVoiceSearch: focusVoiceSearch,
  });

  // Clearing needs no confirmation: the clear button offers the text back until it is edited.
  const handleClear = (): void => {
    if (!isGenerating && textDocument.text.length > 0) textDocument.clear();
  };

  const togglePlayback = (): void => {
    const audio = synthesis.audioRef.current;
    if (!audio) return;
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  };

  const download = (): void => {
    const { downloadUrl, completedResult } = synthesis;
    if (!downloadUrl || !completedResult) return;
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = completedResult.filename;
    document.body.append(link);
    link.click();
    link.remove();
  };

  // Built only while the palette is open: it reflects the page at the moment it is shown.
  const paletteActions = paletteOpen
    ? buildPaletteActions({
        t,
        locale,
        setLocale,
        synthesis: {
          canGenerate,
          isGenerating,
          generate: handleGenerate,
          cancel: synthesis.cancel,
          hasTake: synthesis.audioSrc !== null,
          togglePlayback,
          canDownload: Boolean(synthesis.downloadUrl && synthesis.completedResult),
          download,
        },
        voice: {
          name: selectedVoice ? shortVoiceName(selectedVoice) : null,
          canPreview: Boolean(selectedVoice) && !auth.required,
          isPreviewing: preview.status !== "idle",
          togglePreview: preview.toggle,
          isFavorite: filters.isSelectedVoiceFavorite,
          toggleFavorite: filters.toggleSelectedFavorite,
          favoriteOnly: filters.favoriteOnly,
          canFilterFavorites: filters.totalFavoritesInCatalog > 0,
          setFavoriteOnly: filters.setFavoriteOnly,
          focusSearch: focusVoiceSearch,
        },
        text: {
          canImport: !isGenerating,
          importFile: () => fileInputRef.current?.click(),
          canClear: !isGenerating && textDocument.text.length > 0,
          clear: handleClear,
          canUndo: textDocument.undoable !== null && !isGenerating,
          undoLabel: textDocument.undoable?.kind === "import" ? t("撤销导入") : t("撤销清空"),
          undo: textDocument.undo,
          focus: () => textareaRef.current?.focus(),
        },
        settings: {
          quality: parameters.quality,
          setQuality: parameters.setQuality,
          canReset: !parameters.isAllDefault,
          reset: parameters.resetAll,
          canUndoReset: parameters.canUndoReset,
          undoReset: parameters.undoReset,
        },
        openRepository: () => {
          window.open(REPOSITORY_URL, "_blank", "noopener,noreferrer");
        },
      })
    : NO_ACTIONS;
  const favoriteVoices = useMemo(
    () => (paletteOpen ? voices.filter((voice) => filters.favoriteIds.has(voice.id)) : []),
    [paletteOpen, voices, filters.favoriteIds],
  );

  return (
    <div className="app">
      <WorkbenchHeader
        apiStatus={connection.apiStatus}
        onOpenPalette={() => setPaletteOpen(true)}
      />

      <main className="workbench">
        {/* Above the text on phones, atop the inspector column on wider screens. */}
        {auth.required && <AuthCard auth={auth} inputRef={apiKeyInputRef} />}
        <EditorPanel
          textDocument={textDocument}
          isGenerating={isGenerating}
          onClear={handleClear}
          textareaRef={textareaRef}
          fileInputRef={fileInputRef}
          notices={
            <LanguageHintNotice
              hint={languageHint.hint}
              switched={languageHint.switched}
              onAccept={languageHint.accept}
              onUndo={languageHint.undo}
              onDismiss={languageHint.dismiss}
            />
          }
          actions={
            <>
              <CurrentVoiceButton voice={selectedVoice} onClick={showVoicePicker} />
              <SynthesisActions
                synthesis={synthesis}
                canGenerate={canGenerate}
                onGenerate={handleGenerate}
                cancelButtonRef={cancelButtonRef}
                synthesizeButtonRef={synthesizeButtonRef}
              />
            </>
          }
        />
        <ResultPanel
          synthesis={synthesis}
          playButtonRef={playButtonRef}
          takes={recentTakes.takes}
          sidePlayer={sidePlayer}
          onRetry={canGenerate ? handleGenerate : undefined}
        />

        <aside className="inspector" aria-label={t("语音参数配置")}>
          <VoicePicker
            sectionRef={voicePickerRef}
            searchInputRef={voiceSearchRef}
            listRef={voiceListRef}
            voices={voices}
            voiceError={connection.voiceError}
            onRetryCatalog={connection.retryCatalog}
            selectedVoiceId={selectedVoiceId}
            onSelectVoice={connection.selectVoice}
            filters={filters}
            catalogStatus={connection.catalogStatus}
            preview={{
              status: preview.status,
              error: preview.error,
              onToggle: preview.toggle,
              disabled: auth.required,
            }}
          />
          <ParameterControls parameters={parameters} />
        </aside>
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        actions={paletteActions}
        voices={voices}
        selectedVoiceId={selectedVoiceId}
        favoriteVoices={favoriteVoices}
        onSelectVoice={connection.selectVoice}
      />
    </div>
  );
}
