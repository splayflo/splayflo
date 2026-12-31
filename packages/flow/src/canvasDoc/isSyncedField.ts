import {
  DATA_KEY,
  EDGE_PER_DEVICE_FIELDS,
  NODE_PER_DEVICE_FIELDS,
} from "./canvasDocLayout";
import type { ElementKind } from "./types";

/** A top-level field the element's map holds: not its id, not data, not per-device. */
export function isSyncedField(kind: ElementKind, field: string): boolean {
  if (field === "id" || field === DATA_KEY) {
    return false;
  }
  const perDevice =
    kind === "node" ? NODE_PER_DEVICE_FIELDS : EDGE_PER_DEVICE_FIELDS;
  return !perDevice.has(field);
}
