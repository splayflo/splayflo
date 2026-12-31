export function numberArray(value: unknown): readonly number[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (entry): entry is number =>
      typeof entry === "number" && Number.isFinite(entry)
  );
}
