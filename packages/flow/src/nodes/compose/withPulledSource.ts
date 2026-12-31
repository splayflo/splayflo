import { isRecord } from "@/utils/isRecord";
import { COMPOSE_SOURCE_KEY } from "./constants";
import type { ImageMediaRef } from "./types";

/**
 * The edges with `picture` stored as the named wire's pulled picture. An
 * automatic pull (`onlyIfEmpty`) leaves a wire that already holds one: the
 * first device's pull stands, and a refresh is the person's to make. A source
 * that names its picture's render (`renderKey`) has the name stored with it, so
 * a later comparison needs no bytes.
 */
export function withPulledSource<
  TEdge extends { id: string; data?: Record<string, unknown> },
>(
  edges: readonly TEdge[],
  edgeId: string,
  picture: ImageMediaRef,
  onlyIfEmpty: boolean,
  renderKey: string | null
): TEdge[] {
  return edges.map((edge) => {
    if (edge.id !== edgeId) {
      return edge;
    }
    const data = isRecord(edge.data) ? edge.data : {};
    if (onlyIfEmpty && data[COMPOSE_SOURCE_KEY] !== undefined) {
      return edge;
    }
    return {
      ...edge,
      data: {
        ...data,
        [COMPOSE_SOURCE_KEY]:
          renderKey === null ? picture : { ...picture, renderKey },
      },
    };
  });
}
