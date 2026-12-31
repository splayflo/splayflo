import {
  CANVAS_EDGES,
  CANVAS_NODES,
  readNodeIncarnation,
  sharedCanvasRevision as revisionOf,
  sharedCanvasValueIdentity as yRevision,
} from "@splayflo/sync";
import * as Y from "@splayflo/sync/document";
import type {
  AgentGraphIdentity,
  AgentHistoryRead,
  AgentPoint,
  AgentWire,
} from "./types";

export const nodesOf = (doc: Y.Doc) => doc.getMap<Y.Map<unknown>>(CANVAS_NODES);
export const wiresOf = (doc: Y.Doc) => doc.getMap<Y.Map<unknown>>(CANVAS_EDGES);

export function identityOf(
  id: string,
  value: unknown
): AgentGraphIdentity | null {
  const incarnation = readNodeIncarnation(value);
  return incarnation === null ? null : { id, incarnation };
}

export function sameIdentity(
  a: AgentGraphIdentity,
  b: AgentGraphIdentity
): boolean {
  return (
    a.id === b.id &&
    a.incarnation.client === b.incarnation.client &&
    a.incarnation.clock === b.incarnation.clock
  );
}

export function dataOf(node: Y.Map<unknown>): Y.Map<unknown> | null {
  const data = node.get("data");
  return data instanceof Y.Map ? data : null;
}

export function readPosition(value: unknown): AgentPoint | null {
  return typeof value === "object" &&
    value !== null &&
    "x" in value &&
    typeof value.x === "number" &&
    Number.isFinite(value.x) &&
    "y" in value &&
    typeof value.y === "number" &&
    Number.isFinite(value.y)
    ? { x: value.x, y: value.y }
    : null;
}

export { revisionOf, yRevision };

export function readAgentWires(doc: Y.Doc): AgentWire[] {
  return ordered(wiresOf(doc)).flatMap(([id, map]) => {
    const identity = identityOf(id, map);
    if (identity === null || !(map instanceof Y.Map)) {
      return [];
    }
    const source = map.get("source");
    const target = map.get("target");
    const sourceHandle = map.get("sourceHandle");
    const targetHandle = map.get("targetHandle");
    if (typeof source !== "string" || typeof target !== "string") {
      return [];
    }
    return [
      {
        ...identity,
        source,
        target,
        sourceHandle: typeof sourceHandle === "string" ? sourceHandle : null,
        targetHandle: typeof targetHandle === "string" ? targetHandle : null,
        revision: revisionOf([
          yRevision(map),
          identityOf(source, nodesOf(doc).get(source)),
          identityOf(target, nodesOf(doc).get(target)),
        ]),
      },
    ];
  });
}

export function ordered(
  map: Y.Map<Y.Map<unknown>>
): [string, Y.Map<unknown>][] {
  return [...map.entries()].sort(([aId, a], [bId, b]) => {
    const ar = a instanceof Y.Map ? a.get("rank") : null;
    const br = b instanceof Y.Map ? b.get("rank") : null;
    if (typeof ar !== "string") {
      return typeof br === "string" ? 1 : 0;
    }
    if (typeof br !== "string") {
      return -1;
    }
    return ar < br ? -1 : ar > br ? 1 : aId < bId ? -1 : aId > bId ? 1 : 0;
  });
}

/** An extra fractional digit sorts after a valid rank and remains a native rank. */
export function appendRank(elements: Y.Map<Y.Map<unknown>>): string | null {
  const last = ordered(elements).at(-1)?.[1];
  if (last === undefined) {
    return "a0";
  }
  const rank = last instanceof Y.Map ? last.get("rank") : null;
  return typeof rank === "string" ? `${rank}V` : null;
}

export function inputWires(
  wires: AgentWire[],
  id: string,
  handle: string
): AgentWire[] {
  return wires.filter(
    (wire) => wire.target === id && wire.targetHandle === handle
  );
}

export function inputRevision(
  wires: AgentWire[],
  id: string,
  handle: string
): string {
  return revisionOf(
    inputWires(wires, id, handle).map(
      ({ id: wireId, incarnation, source, sourceHandle }) => [
        wireId,
        incarnation,
        source,
        sourceHandle,
      ]
    )
  );
}

export function selectedHistoryRevision(
  history: AgentHistoryRead
): string | null {
  if (history.kind === "absent") {
    return revisionOf(null);
  }
  if (history.kind !== "present") {
    return null;
  }
  const { selectedVersionId, versions } = history.record;
  const selected = versions.find(({ id }) => id === selectedVersionId);
  return selectedVersionId === null
    ? revisionOf(null)
    : selected === undefined
      ? null
      : revisionOf(selected);
}

export function historyRevision(history: AgentHistoryRead): string | null {
  return history.kind === "present"
    ? revisionOf(history.record)
    : history.kind === "absent"
      ? revisionOf(null)
      : null;
}
