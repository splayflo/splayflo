import type { Node } from "@xyflow/react";

/**
 * React Flow requires a parent to precede its children in the nodes array:
 * `updateChildNode` warns otherwise, and `getElementsToRemove` only cascades a
 * delete to a child it meets *after* the parent. Both make this an invariant on
 * every array handed to React Flow, not only on persisted snapshots.
 *
 * The reorder is deliberately minimal. Root nodes keep their relative order,
 * and each child is emitted immediately after its parent, so the relative
 * order of two frames survives. That order is what `frameOverlappingNode` reads as
 * "topmost".
 *
 * A node whose parent is absent loses `parentId`: its position would otherwise
 * be interpreted in a parent space that does not exist.
 */
export function orderParentsFirst(nodes: Node[]): Node[];
export function orderParentsFirst(nodes: readonly Node[]): readonly Node[];
export function orderParentsFirst(
  nodes: readonly Node[]
): Node[] | readonly Node[] {
  const present = new Set(nodes.map((node) => node.id));
  const normalized: Node[] = nodes.map((node): Node => {
    if (node.parentId !== undefined && !present.has(node.parentId)) {
      const { parentId: _parentId, ...rest } = node;
      return rest;
    }
    return node;
  });

  const childrenOf = new Map<string, Node[]>();
  for (const node of normalized) {
    if (node.parentId === undefined) {
      continue;
    }
    const siblings = childrenOf.get(node.parentId);
    if (siblings === undefined) {
      childrenOf.set(node.parentId, [node]);
    } else {
      siblings.push(node);
    }
  }

  const ordered: Node[] = [];
  const emit = (node: Node): void => {
    ordered.push(node);
    for (const child of childrenOf.get(node.id) ?? []) {
      emit(child);
    }
  };

  for (const node of normalized) {
    if (node.parentId === undefined || !present.has(node.parentId)) {
      emit(node);
    }
  }

  if (
    ordered.length === nodes.length &&
    ordered.every((node, index) => node === nodes[index])
  ) {
    return nodes;
  }
  return ordered;
}
