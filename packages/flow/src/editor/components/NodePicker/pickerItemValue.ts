import type { NodePickerItem } from "./pickerItemFromDefinition";

export function pickerItemValue(item: NodePickerItem): string {
  if (item.group === undefined) {
    return item.label.toLowerCase();
  }
  return `${item.group} ${item.label}`.toLowerCase();
}
