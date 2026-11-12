import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readSupabaseConfig } from "./config";
export { readSupabaseConfig } from "./config";
let client: SupabaseClient | null = null;
export function getSupabaseClient() {
  const config = readSupabaseConfig();
  if (!config) return null;
  if (!client)
    client = createClient(config.url, config.key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "implicit",
      },
    });
  return client;
}
