import * as Y from "yjs";
import { RANK_KEY } from "@/canvasDoc/canvasDocLayout";
import type { ObjectParts } from "@/registry/types";

/** What one stack item changed, by object (Yjs editor model spec §4). */
export type ObjectChanges = {
  /** The objects with a part it changed. */
  touched: Set<string>;
  /** The nodes it added or removed: it touches every object of each. */
  nodes: Set<string>;
  /** The object each change belongs to; null for a change that is no object's part. */
  parts: Set<string | null>;
};

export type ObjectLookup = {
  objectsOfNode: (nodeId: string) => readonly ObjectParts[];
  /** The socket a wire runs into, from the document, the store or this device's last copy. */
  edgeEnds: (
    edgeId: string
  ) => { target: string; targetHandle: string | null | undefined } | null;
};

const keyOf = (type: { _item: Y.Item | null } | null): string | null => {
  const key = type?._item?.parentSub;
  return typeof key === "string" ? key : null;
};

/**
 * Sorts what a stack item's transaction changed into objects, from the
 * changed parent types a stack event carries, across the whole document. A
 * change is an object's part when it is in the object's fragment, is one of
 * its data keys, or adds, removes or re-ranks a wire into one of its sockets, or
 * changes one of that socket's declared wire data keys. Adding or removing a node
 * touches every object of that node and is no object's part.
 */
export function classifyObjectChanges(
  changedParentTypes: Iterable<readonly [unknown, readonly unknown[]]>,
  maps: { nodes: Y.Map<unknown>; edges: Y.Map<unknown> },
  lookup: ObjectLookup
): ObjectChanges {
  const changes: ObjectChanges = {
    touched: new Set(),
    nodes: new Set(),
    parts: new Set(),
  };
  const part = (object: string | null): void => {
    changes.parts.add(object);
    if (object !== null) {
      changes.touched.add(object);
    }
  };
  const nodeObject = (
    nodeId: string,
    matches: (parts: ObjectParts) => boolean
  ): string | null => {
    const found = lookup.objectsOfNode(nodeId).find(matches);
    return found === undefined ? null : `${nodeId}:${found.name}`;
  };
  const socketObject = (
    edgeId: string,
    matches: (edgeDataKeys: readonly string[]) => boolean = () => true
  ): string | null => {
    const ends = lookup.edgeEnds(edgeId);
    return ends === null
      ? null
      : nodeObject(ends.target, (parts) =>
          (parts.sockets ?? []).some(
            (socket) =>
              socket.handle === ends.targetHandle &&
              matches(socket.edgeDataKeys)
          )
        );
  };
  const events = new Set<Y.YEvent<Y.AbstractType<unknown>>>();
  for (const [, list] of changedParentTypes) {
    for (const event of list) {
      if (event instanceof Y.YEvent) {
        events.add(event);
      }
    }
  }
  for (const event of events) {
    const target: Y.AbstractType<unknown> = event.target;
    const keys = event instanceof Y.YMapEvent ? [...event.keysChanged] : [];
    const parent = target.parent;
    const grandparent = parent?.parent ?? null;
    if (Object.is(target, maps.nodes)) {
      for (const nodeId of keys) {
        changes.nodes.add(nodeId);
        part(null);
      }
    } else if (Object.is(target, maps.edges)) {
      for (const edgeId of keys) {
        part(socketObject(edgeId));
      }
    } else if (Object.is(parent, maps.nodes)) {
      // A node's own fields: geometry, parentId, its rank. No object's part.
      part(null);
    } else if (Object.is(parent, maps.edges)) {
      const edgeId = keyOf(target);
      for (const field of keys) {
        part(
          field === RANK_KEY && edgeId !== null ? socketObject(edgeId) : null
        );
      }
    } else if (Object.is(grandparent, maps.nodes)) {
      const nodeId = keyOf(parent);
      for (const key of keys) {
        part(
          nodeId === null
            ? null
            : nodeObject(
                nodeId,
                (parts) =>
                  parts.fragmentKey === key ||
                  (parts.dataKeys?.includes(key) ?? false)
              )
        );
      }
    } else if (Object.is(grandparent, maps.edges)) {
      const edgeId = keyOf(parent);
      for (const key of keys) {
        part(
          edgeId === null
            ? null
            : socketObject(edgeId, (edgeDataKeys) => edgeDataKeys.includes(key))
        );
      }
    } else {
      part(fragmentObject(target, maps.nodes, lookup));
    }
  }
  return changes;
}

/** The object whose fragment holds `type`, a change somewhere inside a prompt. */
function fragmentObject(
  type: Y.AbstractType<unknown>,
  nodes: Y.Map<unknown>,
  lookup: ObjectLookup
): string | null {
  let current: Y.AbstractType<unknown> | null = type;
  while (current !== null) {
    const element: Y.AbstractType<unknown> | null =
      current.parent?.parent ?? null;
    if (current instanceof Y.XmlFragment && Object.is(element?.parent, nodes)) {
      const nodeId = keyOf(element);
      const key = keyOf(current);
      const found =
        nodeId === null
          ? undefined
          : lookup
              .objectsOfNode(nodeId)
              .find((parts) => parts.fragmentKey === key);
      return found === undefined || nodeId === null
        ? null
        : `${nodeId}:${found.name}`;
    }
    current = current.parent;
  }
  return null;
}
