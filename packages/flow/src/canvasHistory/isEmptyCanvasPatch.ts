import type { CanvasPatch } from "./types";

/** A patch with nothing in it makes no step. */
export function isEmptyCanvasPatch(patch: CanvasPatch): boolean {
  return (
    patch.nodes.added.length === 0 &&
    patch.nodes.removed.length === 0 &&
    patch.nodes.changed.length === 0 &&
    patch.edges.added.length === 0 &&
    patch.edges.removed.length === 0 &&
    (patch.edges.changed?.length ?? 0) === 0 &&
    patch.edges.order === undefined
  );
}
