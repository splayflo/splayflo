import * as Y from "yjs";
import { DATA_KEY, NODES_MAP } from "./canvasDocLayout";

/** The Yjs text of one prompt in `doc`, or null when the node has none for `key`. */
export function readPromptFragment(
  doc: Y.Doc | null,
  nodeId: string,
  key: string
): Y.XmlFragment | null {
  const data = doc
    ?.getMap<Y.Map<unknown>>(NODES_MAP)
    .get(nodeId)
    ?.get(DATA_KEY);
  const value = data instanceof Y.Map ? data.get(key) : undefined;
  return value instanceof Y.XmlFragment ? value : null;
}
