import * as Y from "yjs";
import { DATA_KEY, NODES_MAP } from "./canvasDocLayout";

/**
 * The value `key` holds in node `nodeId`'s data map in `doc`, as plain JSON
 * (sync spec §9, "Claims"; §10): `undefined` with no document, when the node,
 * its data map or the key is absent, and for a prompt (Yjs text; see
 * `readPromptFragment`).
 */
export function readDataValue(
  doc: Y.Doc | null,
  nodeId: string,
  key: string
): unknown {
  const data = doc
    ?.getMap<Y.Map<unknown>>(NODES_MAP)
    .get(nodeId)
    ?.get(DATA_KEY);
  const value = data instanceof Y.Map ? data.get(key) : undefined;
  return value instanceof Y.AbstractType ? undefined : value;
}
