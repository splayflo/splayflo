/** The provider name for a reference's zero-based position in the ordered inputs. */
export function indexedReferenceName(index: number): string {
  return `ref${index + 1}`;
}
