import chinese from "./translations/zh-CN.json";

export type Language = "en" | "zh-CN";
export { languageKey } from "./demo-storage";
export const languageEvent = "jpglass-portfolio-demo-language-change";

export function translate(
  language: Language,
  text: string | undefined,
  values?: Record<string, string | number>,
): string {
  if (!text) return "";
  const key = text.replace(/\s+/g, " ").trim();
  const value =
    language === "zh-CN" ? (chinese as Record<string, string>)[key] : undefined;
  const result = value
    ? `${/^\s/.test(text) ? " " : ""}${value}${/\s$/.test(text) ? " " : ""}`
    : text;
  return result.replace(/\{(\w+)\}/g, (match, name: string) =>
    values?.[name] === undefined ? match : String(values[name]),
  );
}
