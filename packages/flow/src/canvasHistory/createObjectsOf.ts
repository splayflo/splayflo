import type { Node } from "@xyflow/react";
import type { FlowNodeSpec, ObjectParts } from "@/registry/types";
import { getNodeKind } from "@/utils/getNodeKind";
import type { ObjectsOf } from "./types";

const NONE: readonly ObjectParts[] = [];

/**
 * A kind's objects (Yjs editor model spec §4): one per `fragmentDataKeys`
 * key, named after it, then the ones `objectHistories` declares.
 */
export function createObjectsOf(registry: {
  definitions: ReadonlyMap<
    string,
    Pick<
      FlowNodeSpec<Record<string, unknown>>,
      "fragmentDataKeys" | "objectHistories"
    >
  >;
}): ObjectsOf {
  return (node: Node) => {
    const kind = getNodeKind(node);
    const definition =
      kind === undefined ? undefined : registry.definitions.get(kind);
    if (definition === undefined) {
      return NONE;
    }
    const prompts = (definition.fragmentDataKeys ?? []).map(
      (key): ObjectParts => ({ name: key, fragmentKey: key })
    );
    return [...prompts, ...(definition.objectHistories?.(node) ?? [])];
  };
}
