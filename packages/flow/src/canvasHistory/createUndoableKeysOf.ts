import type { Node } from "@xyflow/react";
import type { FlowRegistry } from "@/registry/types";
import { getNodeKind } from "@/utils/getNodeKind";
import type { UndoableKeysOf } from "./types";

/** Every kind has a name the user can set. */
export const BASE_UNDOABLE_DATA_KEYS: readonly string[] = [
  "name",
  "nameCleared",
];

export function createUndoableKeysOf(
  registry: Pick<FlowRegistry<Record<string, unknown>>, "definitions">
): UndoableKeysOf {
  const byKind = new Map<string, readonly string[]>();
  for (const [kind, definition] of registry.definitions) {
    byKind.set(kind, [
      ...BASE_UNDOABLE_DATA_KEYS,
      ...(definition.undoableDataKeys ?? []),
    ]);
  }
  return (node: Node) => {
    const kind = getNodeKind(node);
    const keys = kind === undefined ? undefined : byKind.get(kind);
    return keys ?? BASE_UNDOABLE_DATA_KEYS;
  };
}
