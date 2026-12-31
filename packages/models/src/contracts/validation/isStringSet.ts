export function isStringSet(value: unknown): value is readonly string[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item: unknown) => typeof item === "string" && item.trim().length > 0
    ) &&
    new Set(value).size === value.length
  );
}
