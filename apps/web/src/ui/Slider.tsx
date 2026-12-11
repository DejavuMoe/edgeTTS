import { useI18n } from "../i18n.js";
import React, { useRef } from "react";

export interface SliderProps {
  id: string;
  label: string;
  value: number;
  formattedValue: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  onReset?: () => void;
  isDefault?: boolean;
  /**
   * The neutral value, such as 1.0× speed. Reset restores it, a notch marks it on the track
   * when it lies inside the range, and a drag on a touch screen that crosses it ticks once.
   */
  defaultValue?: number;
  resetAriaLabel?: string;
  disabled?: boolean;
  className?: string;
}

/** A short tick where the device can vibrate: felt as a detent, never as an alert. */
const DETENT_VIBRATION_MS = 8;

function vibrate(): void {
  try {
    navigator.vibrate?.(DETENT_VIBRATION_MS);
  } catch {
    // Not allowed here; the notch on the track still shows the default.
  }
}

export function Slider({
  id,
  label,
  value,
  formattedValue,
  min,
  max,
  step,
  onChange,
  onReset,
  isDefault,
  defaultValue,
  resetAriaLabel,
  disabled = false,
  className = "",
}: SliderProps) {
  const { t } = useI18n();
  const span = max - min || 1;
  const percentage = Math.max(0, Math.min(100, ((value - min) / span) * 100));
  const reset = onReset ?? (defaultValue !== undefined ? () => onChange(defaultValue) : undefined);
  const atDefault = isDefault ?? (defaultValue !== undefined && value === defaultValue);
  const markRatio =
    defaultValue !== undefined && defaultValue > min && defaultValue < max
      ? (defaultValue - min) / span
      : null;
  const touchDragRef = useRef(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const next = parseFloat(e.target.value);
    if (touchDragRef.current && defaultValue !== undefined) {
      const crossed =
        next === defaultValue ||
        (value < defaultValue && next > defaultValue) ||
        (value > defaultValue && next < defaultValue);
      if (crossed && value !== defaultValue) vibrate();
    }
    onChange(next);
  };

  return (
    <div className={`control-group ui-slider-group ${className}`}>
      <div className="control-header">
        <label htmlFor={id} className="control-label">
          {label}
        </label>
        {reset && (
          <button
            type="button"
            className="btn-reset"
            onClick={reset}
            disabled={disabled || atDefault}
            aria-label={resetAriaLabel ?? t("重置")}
            title={t("重置")}
          >
            <svg
              viewBox="0 0 16 16"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 8a5 5 0 1 0 1.5-3.55" />
              <path d="M3 2.5v2.5h2.5" />
            </svg>
          </button>
        )}
        <span className="control-value">{formattedValue}</span>
      </div>
      <div className="ui-slider-track-wrap">
        {markRatio !== null && (
          <span
            className="ui-slider-default-mark"
            data-active={atDefault || undefined}
            style={{ "--mark": markRatio } as React.CSSProperties}
            aria-hidden="true"
          />
        )}
        <input
          id={id}
          type="range"
          className="control-slider"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={handleChange}
          onPointerDown={(e) => {
            touchDragRef.current = e.pointerType === "touch";
          }}
          onPointerUp={() => {
            touchDragRef.current = false;
          }}
          onPointerCancel={() => {
            touchDragRef.current = false;
          }}
          disabled={disabled}
          style={
            {
              "--slider-progress": `${percentage}%`,
            } as React.CSSProperties
          }
        />
      </div>
    </div>
  );
}
