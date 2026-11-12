import type { NextConfig } from "next";
import { readSupabaseConfig } from "./src/lib/supabase/config";
// Reject privileged keys before they can be inlined into public JavaScript.
readSupabaseConfig();
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const config: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
  devIndicators: false,
};
export default config;
