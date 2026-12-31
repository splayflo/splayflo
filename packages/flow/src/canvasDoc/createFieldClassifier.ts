import type { FlowNodeSpec } from "@/registry/types";
import { getNodeKind } from "@/utils/getNodeKind";
import type { FieldClassifier } from "./types";

const NONE: readonly string[] = [];

/**
 * Reads each kind's `localDataKeys` and `fragmentDataKeys` once, as
 * `createUndoableKeysOf` reads undoable keys.
 */
export function createFieldClassifier(registry: {
  definitions: ReadonlyMap<
    string,
    Pick<
      FlowNodeSpec<Record<string, unknown>>,
      "localDataKeys" | "fragmentDataKeys"
    >
  >;
}): FieldClassifier {
  const localByKind = new Map<string, ReadonlySet<string>>();
  const fragmentsByKind = new Map<string, readonly string[]>();
  for (const [kind, definition] of registry.definitions) {
    localByKind.set(kind, new Set(definition.localDataKeys ?? []));
    fragmentsByKind.set(kind, definition.fragmentDataKeys ?? NONE);
  }
  return {
    isLocalDataKey: (node, key) => {
      const kind = getNodeKind(node);
      return kind === undefined
        ? false
        : (localByKind.get(kind)?.has(key) ?? false);
    },
    fragmentKeysOf: (node) => {
      const kind = getNodeKind(node);
      return kind === undefined ? NONE : (fragmentsByKind.get(kind) ?? NONE);
    },
  };
}
