import fontMetrics from "./font-metrics.json";
/** Standard Helvetica metrics extracted with scripts/generate-font-metrics.mjs.
 * Pure data keeps reference-layout measurement identical in Node and a browser.
 */
export function textWidth(text: string, size = 8.5, bold = false) {
  const metrics = fontMetrics[bold ? "Helvetica-Bold" : "Helvetica"];
  const widths: Record<string, number> = metrics.widths;
  const kerning: Record<string, number> = metrics.kerning;
  const chars = Array.from(text);
  let width = 0;
  for (let i = 0; i < chars.length; i++) {
    width += widths[chars[i]] ?? widths["?"];
    if (i + 1 < chars.length) width += kerning[chars[i] + chars[i + 1]] ?? 0;
  }
  return (width * size) / 1000;
}
export function wrapText(
  value: string,
  width: number,
  size = 8.5,
  bold = false,
): string {
  return value
    .split("\n")
    .flatMap((paragraph) => {
      if (!paragraph) return [""];
      const result: string[] = [];
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        const candidate = line ? `${line} ${word}` : word;
        if (textWidth(candidate, size, bold) <= width) {
          line = candidate;
          continue;
        }
        if (line) {
          result.push(line);
          line = "";
        }
        for (const char of word) {
          if (textWidth(line + char, size, bold) > width && line) {
            result.push(line);
            line = "";
          }
          line += char;
        }
      }
      result.push(line);
      return result;
    })
    .join("\n");
}
export const lines = (text: string) => text.split("\n").length;
