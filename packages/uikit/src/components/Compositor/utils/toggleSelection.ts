import type { CompositorSelection } from "@/components/Compositor/types";

export function toggleSelection(
  selection: CompositorSelection,
  kind: "layer" | "mark",
  id: string
): CompositorSelection {
  const flip = (ids: string[]) =>
    ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
  return kind === "layer"
    ? { ...selection, layerIds: flip(selection.layerIds) }
    : { ...selection, markIds: flip(selection.markIds) };
}
