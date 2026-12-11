import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_WORKBENCH_PREFERENCES,
  saveWorkbenchPreferences,
  type WorkbenchPreferencesV1,
} from "../lib/preferences.js";

export type Quality = WorkbenchPreferencesV1["quality"];

/** The settings a reset replaced, kept so the reset can be undone. */
interface DeliverySettings {
  readonly quality: Quality;
  readonly speed: number;
  readonly pitchSemitones: number;
  readonly volume: number;
}

/**
 * Quality and prosody controls, persisted with the selected voice. Nothing is saved until a
 * voice has been resolved, so an empty initial selection never overwrites stored preferences.
 * Resetting them all needs no confirmation: it can be undone until a setting next changes.
 */
export function useSynthesisParameters(
  initialPreferences: WorkbenchPreferencesV1,
  selectedVoiceId: string,
) {
  const isHydratedRef = useRef<boolean>(false);
  const [quality, setQualityState] = useState<Quality>(initialPreferences.quality);
  const [speed, setSpeedState] = useState<number>(initialPreferences.speed);
  const [pitchSemitones, setPitchState] = useState<number>(initialPreferences.pitchSemitones);
  const [volume, setVolumeState] = useState<number>(initialPreferences.volume);
  const [beforeReset, setBeforeReset] = useState<DeliverySettings | null>(null);

  // Persist non-sensitive preferences only after hydration and when a valid voice is active
  useEffect(() => {
    if (!isHydratedRef.current) {
      if (!selectedVoiceId) {
        return;
      }
      isHydratedRef.current = true;
    }
    saveWorkbenchPreferences({
      voiceId: selectedVoiceId,
      quality,
      speed,
      pitchSemitones,
      volume,
    });
  }, [selectedVoiceId, quality, speed, pitchSemitones, volume]);

  // Each setter also ends the chance to undo a reset, which would discard this change. Stable,
  // like the state setters they wrap.
  const setQuality = useCallback((value: Quality): void => {
    setQualityState(value);
    setBeforeReset(null);
  }, []);
  const setSpeed = useCallback((value: number): void => {
    setSpeedState(value);
    setBeforeReset(null);
  }, []);
  const setPitchSemitones = useCallback((value: number): void => {
    setPitchState(value);
    setBeforeReset(null);
  }, []);
  const setVolume = useCallback((value: number): void => {
    setVolumeState(value);
    setBeforeReset(null);
  }, []);

  const isAllDefault =
    quality === DEFAULT_WORKBENCH_PREFERENCES.quality &&
    speed === DEFAULT_WORKBENCH_PREFERENCES.speed &&
    pitchSemitones === DEFAULT_WORKBENCH_PREFERENCES.pitchSemitones &&
    volume === DEFAULT_WORKBENCH_PREFERENCES.volume;

  const apply = (settings: DeliverySettings): void => {
    setQualityState(settings.quality);
    setSpeedState(settings.speed);
    setPitchState(settings.pitchSemitones);
    setVolumeState(settings.volume);
  };

  const resetAll = (): void => {
    if (isAllDefault) return;
    setBeforeReset({ quality, speed, pitchSemitones, volume });
    apply(DEFAULT_WORKBENCH_PREFERENCES);
  };

  /** Puts back the settings the last reset replaced. */
  const undoReset = (): void => {
    if (!beforeReset) return;
    apply(beforeReset);
    setBeforeReset(null);
  };

  return {
    quality,
    setQuality,
    speed,
    setSpeed,
    pitchSemitones,
    setPitchSemitones,
    volume,
    setVolume,
    isAllDefault,
    resetAll,
    canUndoReset: beforeReset !== null,
    undoReset,
  };
}
