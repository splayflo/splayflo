import { describeModel3dSource } from "./describeModel3dSource";
import type { Model3dInputWire, Model3dSource } from "./types";

export function model3dPictureSource(
  wires: readonly Model3dInputWire[],
  payload: (wire: Model3dInputWire) => unknown
): Model3dSource {
  if (wires.length > 1) {
    return { kind: "multiple" };
  }
  const wire = wires[0];
  const value = wire === undefined ? undefined : payload(wire);
  return Array.isArray(value)
    ? { kind: "collection" }
    : describeModel3dSource(value);
}
