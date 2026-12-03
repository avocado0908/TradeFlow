"use client";
import { useTranslation } from "./language";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

import { themeKey } from "@/lib/demo-storage";
const eventName = "jpglass-portfolio-demo-theme-change";

function applyTheme() {
  let preference: string | null = null;
  try {
    preference = localStorage.getItem(themeKey);
  } catch {}
  const dark =
    preference === "dark" ||
    (preference !== "light" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

function subscribe(listener: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const update = () => {
    applyTheme();
    listener();
  };
  window.addEventListener("storage", update);
  window.addEventListener(eventName, listener);
  media.addEventListener("change", update);
  update();
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener(eventName, listener);
    media.removeEventListener("change", update);
  };
}

export function ThemeToggle() {
  const { t } = useTranslation();
  const dark = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.theme === "dark",
    () => false,
  );
  const label = dark ? t("Switch to light mode") : t("Switch to dark mode");
  return (
    <button
      type="button"
      className="theme-toggle icon-button"
      aria-label={label}
      title={label}
      aria-pressed={dark}
      onClick={() => {
        const theme = dark ? "light" : "dark";
        try {
          localStorage.setItem(themeKey, theme);
        } catch {}
        document.documentElement.dataset.theme = theme;
        window.dispatchEvent(new Event(eventName));
      }}
    >
      {dark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
