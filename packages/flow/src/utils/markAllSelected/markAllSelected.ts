/**
 * Every item with `selected: true`. An item already selected keeps its
 * identity, so React Flow does not re-render it.
 */
export function markAllSelected<T extends { selected?: boolean }>(
  items: T[]
): T[] {
  return items.map((item) =>
    item.selected === true ? item : { ...item, selected: true }
  );
}
