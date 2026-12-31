import { MODEL3D_MODEL_REFS } from "./constants";
import type { Model3dModelRef } from "./types";

export function isModel3dModelRef(value: unknown): value is Model3dModelRef {
  return (
    value === MODEL3D_MODEL_REFS.sam ||
    value === MODEL3D_MODEL_REFS.tripo ||
    value === MODEL3D_MODEL_REFS.meshy
  );
}
