import type { ObjectParts } from "@/registry/types";
import {
  COMPOSE_LAYER_KEY,
  COMPOSE_SCENE_KEYS,
  COMPOSE_SCENE_OBJECT,
} from "./constants";

/**
 * The scene's object history (spec, "Edits"): its five fields, and the wires
 * into compose-in with their layer settings. Each part is undoable on the
 * canvas too (`undoableDataKeys`, `UNDOABLE_EDGE_DATA_KEYS`).
 */
export function composeObjectParts(inHandle: string): readonly ObjectParts[] {
  return [
    {
      name: COMPOSE_SCENE_OBJECT,
      dataKeys: COMPOSE_SCENE_KEYS,
      sockets: [{ handle: inHandle, edgeDataKeys: [COMPOSE_LAYER_KEY] }],
    },
  ];
}
