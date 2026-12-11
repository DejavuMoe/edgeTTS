import { useI18n } from "../i18n.js";
import { voiceLanguage } from "../lib/text-language.js";
import { localeDisplayName, shortVoiceName } from "../lib/voice-names.js";
import type { LanguageHint, LanguageSwitch } from "./useLanguageHint.js";

export interface LanguageHintNoticeProps {
  readonly hint: LanguageHint | null;
  readonly switched: LanguageSwitch | null;
  readonly onAccept: () => void;
  readonly onUndo: () => void;
  readonly onDismiss: () => void;
}

/**
 * Under the text: the voice does not speak its language, with the voice that does one press
 * away; then, once changed, the way back. Quiet by design: it informs, it never blocks.
 */
export function LanguageHintNotice({
  hint,
  switched,
  onAccept,
  onUndo,
  onDismiss,
}: LanguageHintNoticeProps) {
  const { locale, t } = useI18n();
  const languageName = (code: string): string => localeDisplayName(code, locale) ?? code;

  if (switched) {
    return (
      <div className="sheet-notice">
        <span>{t("已改用 {voice}。", { voice: shortVoiceName(switched.to) })}</span>
        <button type="button" className="btn-text" onClick={onUndo}>
          {t("撤销")}
        </button>
      </div>
    );
  }
  if (!hint) return null;

  const suggestion = shortVoiceName(hint.suggestion);
  return (
    <div className="sheet-notice language-hint">
      <span>
        {t("文本像是{language}，{voice} 说的是{voiceLanguage}。", {
          language: languageName(hint.language),
          voice: shortVoiceName(hint.voice),
          voiceLanguage: languageName(voiceLanguage(hint.voice)),
        })}
      </span>
      <span className="sheet-notice-actions">
        <button
          type="button"
          className="btn-text"
          onClick={onAccept}
          title={hint.suggestion.displayName}
        >
          {t("改用 {voice}", { voice: suggestion })}
        </button>
        <button
          type="button"
          className="btn-icon"
          onClick={onDismiss}
          aria-label={t("不再提示")}
          title={t("不再提示")}
        >
          <svg
            viewBox="0 0 16 16"
            width="12"
            height="12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </span>
    </div>
  );
}
