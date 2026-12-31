import { readWireBands } from "@splayflo/uikit";
import type { Edge } from "@xyflow/react";
import type { EdgeGeometry } from "@/editor/components/FlowEditor/useEdgeSlice/types";
import { pathProgressAt } from "./pathProgressAt";
import type { BandCrossing } from "./wireBandCrossings";

export function addWireBand(
  edges: Edge[],
  crossings: BandCrossing[],
  geometry: EdgeGeometry,
  id: string
): Edge[] {
  if (!crossings.length) {
    return edges;
  }
  const first = crossings[0];
  const firstPoints = first ? (geometry.get(first.edgeId) ?? []) : [];
  const members = new Map(
    edges.map((edge) => [edge.id, readWireBands(edge.data?.wireBands)])
  );
  // Keep an existing channel's lane order, even if its fan-out crosses again
  // where the new stroke lands. Sorting those crossings would twist the trunk.
  const shared = [...(members.get(first?.edgeId ?? "") ?? [])]
    .sort(
      (a, b) =>
        Math.abs(
          pathProgressAt(firstPoints, { x: a.x, y: a.y + a.offset }) -
            (first?.progress ?? 0)
        ) -
        Math.abs(
          pathProgressAt(firstPoints, { x: b.x, y: b.y + b.offset }) -
            (first?.progress ?? 0)
        )
    )
    .find((band) =>
      crossings.every((hit) =>
        members.get(hit.edgeId)?.some((member) => member.id === band.id)
      )
    );
  const ordered = shared
    ? [...crossings].sort(
        (a, b) =>
          (members.get(a.edgeId)?.find((band) => band.id === shared.id)
            ?.offset ?? 0) -
          (members.get(b.edgeId)?.find((band) => band.id === shared.id)
            ?.offset ?? 0)
      )
    : crossings;
  const x = crossings.reduce((sum, hit) => sum + hit.x, 0) / crossings.length;
  const y = crossings.reduce((sum, hit) => sum + hit.y, 0) / crossings.length;
  return edges.map((edge) => {
    const lane = ordered.findIndex((hit) => hit.edgeId === edge.id);
    const crossing = ordered[lane];
    const points = geometry.get(edge.id);
    if (!(crossing && points)) {
      return edge;
    }
    const bands = readWireBands(edge.data?.wireBands);
    const before = bands.findIndex(
      (band) =>
        pathProgressAt(points, { x: band.x, y: band.y + band.offset }) >
        crossing.progress
    );
    bands.splice(before < 0 ? bands.length : before, 0, {
      id,
      x,
      y,
      offset: (lane - (crossings.length - 1) / 2) * 6,
    });
    return { ...edge, data: { ...edge.data, wireBands: bands } };
  });
}
