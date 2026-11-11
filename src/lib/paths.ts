/** Inlined at build time; GitHub Pages projects live below /repository-name. */
export const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
export function assetPath(path: string) {
  return `${basePath}${path.startsWith("/") ? path : `/${path}`}`;
}
export function recordHref(
  kind: "invoice" | "quotation",
  id: string,
  edit = false,
) {
  return `/${kind}s/${edit ? "edit" : "view"}/?id=${encodeURIComponent(id)}`;
}
export function customerHref(id: string) {
  return `/customers/view/?id=${encodeURIComponent(id)}`;
}
