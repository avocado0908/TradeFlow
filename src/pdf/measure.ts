import PDFDocument from "pdfkit";
/** Match the reference's standard Helvetica metrics and insert explicit, measured breaks. */
const metrics = new PDFDocument({ autoFirstPage: false });
export function wrapText(
  value: string,
  width: number,
  size = 8.5,
  bold = false,
): string {
  metrics.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size);
  return value
    .split("\n")
    .flatMap((paragraph) => {
      if (!paragraph) return [""];
      const lines: string[] = [];
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        const candidate = line ? `${line} ${word}` : word;
        if (metrics.widthOfString(candidate) <= width) {
          line = candidate;
          continue;
        }
        if (line) {
          lines.push(line);
          line = "";
        }
        for (const char of word) {
          if (metrics.widthOfString(line + char) > width && line) {
            lines.push(line);
            line = "";
          }
          line += char;
        }
      }
      lines.push(line);
      return lines;
    })
    .join("\n");
}
export const lines = (text: string) => text.split("\n").length;
