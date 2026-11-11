import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ["@react-pdf/renderer", "pdfkit"],
  outputFileTracingIncludes: { "/api/pdf": ["./assets/jpglass-logo.png"] },
};
export default config;
