"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Languages } from "lucide-react";
import {
  languageEvent,
  languageKey,
  translate,
  type Language,
} from "@/lib/i18n";
import { formatDate } from "@/lib/model";

let currentLanguage: Language = "en";
function syncLanguage() {
  try {
    currentLanguage =
      localStorage.getItem(languageKey) === "zh-CN" ? "zh-CN" : "en";
  } catch {}
  document.documentElement.lang = currentLanguage === "en" ? "en-NZ" : "zh-CN";
}
function subscribe(listener: () => void) {
  const sync = () => {
    syncLanguage();
    listener();
  };
  window.addEventListener("storage", sync);
  window.addEventListener(languageEvent, listener);
  sync();
  return () => {
    window.removeEventListener("storage", sync);
    window.removeEventListener(languageEvent, listener);
  };
}
export function useTranslation() {
  const language = useSyncExternalStore(
    subscribe,
    () => currentLanguage,
    () => "en" as Language,
  );
  const t = useCallback(
    (text: string | undefined, values?: Record<string, string | number>) =>
      translate(language, text, values),
    [language],
  );
  const date = useCallback(
    (value: string, withYear = false) => {
      if (language === "en") return formatDate(value, withYear);
      return new Intl.DateTimeFormat("zh-CN", {
        day: "numeric",
        month: "short",
        ...(withYear ? ({ year: "numeric" } as const) : {}),
        timeZone: "UTC",
      }).format(new Date(value + "T12:00:00Z"));
    },
    [language],
  );
  return { language, t, date };
}
export function TranslatedText({ text }: { text: string }) {
  const { t } = useTranslation();
  return t(text);
}
export function LanguageSelector() {
  const { language, t } = useTranslation();
  return (
    <label className="language-selector">
      <Languages size={17} aria-hidden="true" />
      <span className="sr-only">
        {language === "en" ? "Website language" : "网站语言"}
      </span>
      <select
        value={language}
        aria-label={language === "en" ? "Website language" : "网站语言"}
        onChange={(event) => {
          currentLanguage = event.target.value === "zh-CN" ? "zh-CN" : "en";
          try {
            localStorage.setItem(languageKey, currentLanguage);
          } catch {}
          document.documentElement.lang =
            currentLanguage === "en" ? "en-NZ" : "zh-CN";
          window.dispatchEvent(new Event(languageEvent));
        }}
        title={t("Website language")}
      >
        <option value="en">English</option>
        <option value="zh-CN">中文</option>
      </select>
    </label>
  );
}
