/** Keep both endpoints and omit interior labels before they overlap. */
export function selectParameterLabels(
  labels: readonly { value: number; x: number; width: number }[],
  gap = 10
): Set<number> {
  const ordered = [...labels].sort((a, b) => a.x - b.x);
  const first = ordered[0];
  const last = ordered.at(-1);
  const selected = new Set<number>();
  if (!(first && last)) {
    return selected;
  }
  selected.add(first.value);
  selected.add(last.value);
  let right = first.x + first.width / 2;
  for (const label of ordered.slice(1, -1)) {
    const left = label.x - label.width / 2;
    const end = label.x + label.width / 2;
    if (left >= right + gap && end <= last.x - last.width / 2 - gap) {
      selected.add(label.value);
      right = end;
    }
  }
  return selected;
}
