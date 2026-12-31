import type { EditArrangement } from "@splayflo/flow";

/** Unversioned clocks can still follow the originally first wire after a reorder. */
export function resolveEditFrameRate(
  layout: EditArrangement | undefined,
  edges: readonly string[],
  rates: readonly number[]
) {
  const first = layout?.wires[0];
  return (
    layout?.fps ?? (first ? rates[edges.indexOf(first)] : undefined) ?? rates[0]
  );
}
