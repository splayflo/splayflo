export function joinMergeParts(
  texts: readonly string[],
  separator: string
): string {
  return texts
    .map((text) => text.trim())
    .filter((text) => text.length > 0)
    .join(separator);
}
