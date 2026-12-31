import { mergeWiresEqual } from "@/nodes/merge/mergeWiresEqual";
import type { SceneWire } from "./types";

/** Equal wires with equal settings: a store selector's equality, so a new array of the same wires does not re-render. */
export function sceneWiresEqual(
  a: readonly SceneWire[],
  b: readonly SceneWire[]
): boolean {
  return (
    mergeWiresEqual(a, b) &&
    a.every(
      (wire, index) =>
        JSON.stringify(wire.settings) === JSON.stringify(b[index]?.settings)
    )
  );
}
