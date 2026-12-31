/** Moves one item so it ends at `toIndex`; undefined when nothing would change. */
export function reorderById<T extends { id: string }>(
  items: readonly T[],
  id: string,
  toIndex: number
): T[] | undefined {
  const from = items.findIndex((item) => item.id === id);
  const moving = items[from];
  if (
    from < 0 ||
    !moving ||
    from === toIndex ||
    toIndex < 0 ||
    toIndex >= items.length
  ) {
    return undefined;
  }
  const rest = items.filter((item) => item !== moving);
  return [...rest.slice(0, toIndex), moving, ...rest.slice(toIndex)];
}
