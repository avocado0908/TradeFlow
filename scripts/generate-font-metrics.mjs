import PDFDocument from "pdfkit";
import { writeFile } from "node:fs/promises";
const doc = new PDFDocument({ autoFirstPage: false });
const chars = Array.from(
  new Set([
    ...Array.from({ length: 224 }, (_, i) => String.fromCharCode(i + 32)).join(
      "",
    ),
    ..."€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ",
  ]),
);
const result = {};
for (const font of ["Helvetica", "Helvetica-Bold"]) {
  doc.font(font).fontSize(1000);
  const widths = {};
  const kerning = {};
  for (const ch of chars) widths[ch] = doc.widthOfString(ch);
  for (const a of chars)
    for (const b of chars) {
      const value =
        Math.round((doc.widthOfString(a + b) - widths[a] - widths[b]) * 1000) /
        1000;
      if (value) kerning[a + b] = value;
    }
  result[font] = { widths, kerning };
}
await writeFile("src/pdf/font-metrics.json", JSON.stringify(result) + "\n");
