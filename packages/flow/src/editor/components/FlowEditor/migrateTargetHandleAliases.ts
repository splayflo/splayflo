import type { Edge, Node } from "@xyflow/react";
import type { PasteRegistry } from "@/clipboard/types";
import { getNodeKind } from "@/utils/getNodeKind";
import { isRecord } from "@/utils/isRecord";

export type MigrateTargetHandleAliasesResult = {
  edges: Edge[];
  changed: boolean;
};

/**
 * Rewrites edges wired to a legacy target handle (per
 * `registry.targetHandleAliases`) onto their current handle, dropping any
 * edge whose migrated shape is no longer a registered or valid connection,
 * and drops edges from an output listed in `registry.removedSourceHandles`.
 * Returns the original edge array by identity and `changed: false` when
 * nothing needs migrating.
 */
export function migrateTargetHandleAliases(
  nodes: Node[],
  edges: Edge[],
  registry: PasteRegistry
): MigrateTargetHandleAliasesResult {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  let changed = false;

  const migratedEdges = edges.flatMap((edge) => {
    if (
      typeof edge.sourceHandle === "string" &&
      registry.removedSourceHandles.has(edge.sourceHandle)
    ) {
      changed = true;
      return [];
    }
    const replacement =
      typeof edge.targetHandle === "string"
        ? registry.targetHandleAliases[edge.targetHandle]
        : undefined;
    const alias =
      typeof replacement === "string"
        ? replacement
        : replacement?.[edge.sourceHandle ?? ""];
    if (alias === undefined) {
      return [edge];
    }

    changed = true;

    const source = nodesById.get(edge.source);
    const target = nodesById.get(edge.target);
    const sourceKind = getNodeKind(source);
    const targetKind = getNodeKind(target);
    const targetDefinition = targetKind
      ? registry.definitions.get(targetKind)
      : undefined;
    if (
      !(
        targetDefinition?.inputs.includes(alias) &&
        registry.isValidConnection(
          sourceKind,
          edge.sourceHandle,
          targetKind,
          alias,
          {
            sourceData: isRecord(source?.data) ? source.data : undefined,
          }
        )
      )
    ) {
      return [];
    }

    return [{ ...edge, targetHandle: alias }];
  });

  return changed
    ? { edges: migratedEdges, changed: true }
    : { edges, changed: false };
}
