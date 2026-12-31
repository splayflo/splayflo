import * as Y from "yjs";
import {
  CANVAS_DELETED_KEY,
  CANVAS_EDGES,
  CANVAS_META,
  CANVAS_NODES,
} from "./constants";
import { isRecord } from "./isRecord";
import { readNodeIncarnation } from "./readNodeIncarnation";
import type { GenerationProjection, GenerationProjectionSource } from "./types";
import { writeGenerationProjection } from "./writeGenerationProjection";
import type { ChangedKeys, WriterContext } from "./writerTypes";

/** The edges whose source or target names no node: wires whose endpoint a merge removed. */
function danglingEdges(nodes: Y.Map<unknown>, edges: Y.Map<unknown>): string[] {
  const names = (value: unknown) =>
    typeof value === "string" && nodes.has(value);
  return [...edges.entries()]
    .filter(
      ([, edge]) =>
        edge instanceof Y.Map &&
        !(names(edge.get("source")) && names(edge.get("target")))
    )
    .map(([edgeId]) => edgeId);
}

function changedWithin(value: unknown, changed: ChangedKeys): boolean {
  if (!(value instanceof Y.AbstractType)) {
    return false;
  }
  for (const type of changed.keys()) {
    for (
      let parent = type instanceof Y.AbstractType ? type : null;
      parent !== null;
      parent = parent.parent
    ) {
      if (parent === value) {
        return true;
      }
    }
  }
  return false;
}

function repairGeneration(
  context: WriterContext,
  canvasId: string,
  docId: string,
  doc: Y.Doc,
  nodes: Y.Map<unknown>,
  changed: ChangedKeys,
  lookup: GenerationProjectionSource
): void {
  const writes: {
    node: Y.Map<unknown>;
    projection: GenerationProjection | null;
  }[] = [];
  const nodeKeys = changed.get(nodes);
  for (const [nodeId, node] of nodes) {
    if (!(node instanceof Y.Map)) {
      continue;
    }
    const data: unknown = node.get("data");
    const value: unknown =
      data instanceof Y.Map
        ? data.get("generation")
        : isRecord(data) && !(data instanceof Y.AbstractType)
          ? data.generation
          : undefined;
    if (
      !(
        nodeKeys?.has(nodeId) ||
        changed.get(node)?.has("data") ||
        changed.get(data)?.has("generation") ||
        changedWithin(value, changed)
      )
    ) {
      continue;
    }
    const incarnation = readNodeIncarnation(node);
    if (incarnation === null) {
      continue;
    }
    const observed: unknown =
      value instanceof Y.AbstractType ? value.toJSON() : value;
    const projection = lookup({
      personId: context.personId,
      canvasId,
      nodeId,
      incarnation,
      observed: structuredClone(observed),
    });
    writes.push({ node, projection });
  }
  if (writes.length > 0) {
    context.serverWrite(docId, doc, () => {
      for (const { node, projection } of writes) {
        writeGenerationProjection(node, projection);
      }
    });
  }
}

/**
 * The server's writer for a canvas, after a device update to it was stored
 * (spec §4, rows 10 and 13). When the update changed which nodes or edges
 * the canvas holds, every edge whose endpoint is gone is deleted: the server
 * holds every update, so it never mistakes a node not yet received for a
 * deleted one, as a device could during a gap in its stream. When the update
 * set the canvas's own `deleted` flag, the canvas and every history of it are
 * marked deleted and its list entry, if any, removed, whether or not the
 * device's list update ever arrives.
 */
export function writeCanvasRepairs(
  context: WriterContext,
  canvasId: string,
  docId: string,
  doc: Y.Doc,
  changed: ChangedKeys,
  generationProjection?: GenerationProjectionSource
): void {
  const nodes = doc.getMap<unknown>(CANVAS_NODES);
  const edges = doc.getMap<unknown>(CANVAS_EDGES);
  const meta = doc.getMap<unknown>(CANVAS_META);
  if (changed.has(nodes) || changed.has(edges)) {
    const dangling = danglingEdges(nodes, edges);
    if (dangling.length > 0) {
      context.serverWrite(docId, doc, () => {
        for (const edgeId of dangling) {
          edges.delete(edgeId);
        }
      });
    }
  }
  if (
    changed.get(meta)?.has(CANVAS_DELETED_KEY) === true &&
    meta.get(CANVAS_DELETED_KEY) === true
  ) {
    context.deleteCanvas(canvasId, { removeListEntry: true });
    return;
  }
  if (
    generationProjection !== undefined &&
    meta.get(CANVAS_DELETED_KEY) !== true
  ) {
    repairGeneration(
      context,
      canvasId,
      docId,
      doc,
      nodes,
      changed,
      generationProjection
    );
  }
}
