import type { NodePickerItem } from "./pickerItemFromDefinition";

export type GroupedPickerEntry =
  | { type: "ungrouped"; item: NodePickerItem }
  | { type: "group"; heading: string; items: NodePickerItem[] };

export function groupPickerItems(
  items: readonly NodePickerItem[]
): GroupedPickerEntry[] {
  const seenGroups = new Set<string>();
  const entries: GroupedPickerEntry[] = [];

  for (const item of items) {
    const group = item.group;
    if (group === undefined) {
      entries.push({ type: "ungrouped", item });
      continue;
    }
    if (seenGroups.has(group)) {
      continue;
    }
    seenGroups.add(group);
    const grouped = items.filter((candidate) => candidate.group === group);
    if (grouped.length === 0) {
      continue;
    }
    entries.push({ type: "group", heading: group, items: grouped });
  }

  return entries;
}
