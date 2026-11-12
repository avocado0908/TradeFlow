export function readSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || "";
  if (!url && !key) return null;
  if (!url || !key)
    throw new Error(
      "Set both the Supabase project URL and publishable key before enabling cloud storage.",
    );
  const parsed = new URL(url);
  if (
    parsed.protocol !== "https:" &&
    !["localhost", "127.0.0.1"].includes(parsed.hostname)
  )
    throw new Error("Use your HTTPS Supabase project URL.");
  if (key.startsWith("sb_secret_"))
    throw new Error(
      "A secret key must never be used in this website. Use the Supabase publishable key.",
    );
  if (!key.startsWith("sb_publishable_")) {
    try {
      const role = JSON.parse(
        atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
      ).role;
      if (role !== "anon") throw new Error();
    } catch {
      throw new Error(
        "Use a publishable key or legacy anon key, never a service-role key.",
      );
    }
  }
  return { url, key };
}
