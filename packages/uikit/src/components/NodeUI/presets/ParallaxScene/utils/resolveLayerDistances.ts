import type { DistanceSource } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

export type { DistanceSource };

type Placed = { distance: number; source: DistanceSource };

/**
 * Each scene layer's distance from the home camera in meters, in wire order.
 * The depth map's nearest share sits at `nearest` and its farthest at
 * `farthest`, the rest spaced evenly in log distance; a layer the map cannot
 * measure sits between the nearest measured layers before and after it (with
 * one such neighbor, at its distance). Without a usable map the layers spread
 * the same way by order. Distances never decrease down the wire. A hand-set
 * distance replaces its layer's, held between the layer before it (as
 * finally placed) and the next layer's automatic distance.
 */
export function resolveLayerDistances({
  shares,
  overrides,
  nearest,
  farthest,
}: {
  /** Per layer in wire order, 1 nearest … 0 farthest; null: no usable map. */
  shares: readonly (number | null)[] | null;
  overrides: readonly (number | null)[];
  nearest: number;
  farthest: number;
}): Placed[] {
  const count = Math.max(shares?.length ?? 0, overrides.length);
  const measured = shares?.some((share) => share !== null) ?? false;
  const t = (share: number) => 1 - share;
  const at = (position: number) => nearest * (farthest / nearest) ** position;

  // Position along the log scale (0 nearest … 1 farthest) per layer.
  const positions: (number | null)[] = Array.from({ length: count }, (_, i) => {
    if (!(measured && shares)) {
      return count > 1 ? i / (count - 1) : 0;
    }
    const share = shares[i] ?? null;
    return share === null ? null : t(share);
  });

  const automatic: Placed[] = positions.map((position, i) => {
    if (position !== null) {
      return { distance: at(position), source: measured ? "depth" : "order" };
    }
    let before = i - 1;
    while (before >= 0 && positions[before] === null) {
      before -= 1;
    }
    let after = i + 1;
    while (after < count && positions[after] === null) {
      after += 1;
    }
    const front = positions[before] ?? null;
    const back = positions[after] ?? null;
    let between = 0;
    if (front !== null && back !== null) {
      between = front + ((back - front) * (i - before)) / (after - before);
    } else {
      between = front ?? back ?? 0;
    }
    return { distance: at(between), source: "between" };
  });

  for (let i = 1; i < count; i++) {
    const previous = automatic[i - 1];
    const current = automatic[i];
    if (previous && current && current.distance < previous.distance) {
      current.distance = previous.distance;
    }
  }

  const result: Placed[] = [];
  automatic.forEach((entry, i) => {
    const override = overrides[i] ?? null;
    if (override === null) {
      result.push(entry);
      return;
    }
    const lower = result[i - 1]?.distance ?? Number.NEGATIVE_INFINITY;
    const upper = automatic[i + 1]?.distance ?? Number.POSITIVE_INFINITY;
    result.push({
      distance: Math.min(upper, Math.max(lower, override)),
      source: "manual",
    });
  });
  return result;
}
