import { mergeWiresEqual } from "@/nodes/merge/mergeWiresEqual";
import type { ComposeWire } from "./types";

/** Equal wires with equal settings and pulled pictures: a store selector's equality, so a new array of the same wires does not re-render. */
export function composeWiresEqual(
  a: readonly ComposeWire[],
  b: readonly ComposeWire[]
): boolean {
  return (
    mergeWiresEqual(a, b) &&
    a.every(
      (wire, index) =>
        wire.unreadable === b[index]?.unreadable &&
        wire.pulled?.assetId === b[index]?.pulled?.assetId &&
        wire.pulledKey === b[index]?.pulledKey &&
        JSON.stringify(wire.settings) === JSON.stringify(b[index]?.settings)
    )
  );
}
