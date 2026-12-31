export function readModelRef(data: Record<string, unknown>): string {
  if (typeof data.modelRef === "string") {
    return data.modelRef;
  }
  return typeof data.model === "string" ? data.model : "";
}
