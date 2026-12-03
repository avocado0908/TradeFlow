import type { Kind } from "./model";

export const workspaceKey = "jpglass-portfolio-demo-v1";
export const themeKey = `${workspaceKey}:theme`;
export const languageKey = `${workspaceKey}:language`;
export const welcomeKey = `${workspaceKey}:welcome-dismissed`;
const draftPrefix = `${workspaceKey}:draft:`;

export function documentDraftKey(
  epoch: string | undefined,
  kind: Kind,
  id = "new",
) {
  return `${draftPrefix}${epoch || "initial"}:${kind}:${id}`;
}

export function clearDemoDrafts(
  storage: Pick<Storage, "length" | "key" | "removeItem">,
) {
  for (let index = storage.length - 1; index >= 0; index--) {
    const key = storage.key(index);
    if (key?.startsWith(draftPrefix)) storage.removeItem(key);
  }
}
