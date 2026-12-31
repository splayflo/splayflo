export function isWireRecord(
  value: unknown,
  keys: readonly string[]
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Reflect.ownKeys(value).every(
      (key) => typeof key === "string" && keys.includes(key)
    )
  );
}
