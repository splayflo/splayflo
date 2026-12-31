export type NodePickerItem = {
  kind: string;
  label: string;
  group?: string;
  presetModelRef?: string;
};

export function pickerItemFromDefinition(
  kind: string,
  def: { title: string; pickerLabel?: string; pickerGroup?: string } | undefined
): NodePickerItem {
  const label = def?.pickerLabel ?? def?.title ?? kind;
  const group = def?.pickerGroup;
  if (group === undefined) {
    return { kind, label };
  }
  return { kind, label, group };
}
