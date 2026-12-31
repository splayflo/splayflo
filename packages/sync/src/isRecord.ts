/** A plain object: not null, not an array. This package's own guard, since it imports nothing of flow's. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
