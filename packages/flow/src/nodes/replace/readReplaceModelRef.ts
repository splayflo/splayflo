/** A saved model names its host. Even an unavailable selection must remain visible. */
export function readReplaceModelRef(saved: unknown): string {
  return typeof saved === "string" ? saved : "";
}
