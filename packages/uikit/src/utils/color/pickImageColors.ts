import { PICK } from "./constants";
import { oklabToHex } from "./oklabToHex";
import { rgbToOklab } from "./rgbToOklab";
import type { Oklab, PickedColor, PixelGrid } from "./types";

type Pixel = { x: number; y: number; lab: Oklab };
type Cluster = { center: Oklab; members: Pixel[] };

const distance = (a: Oklab, b: Oklab) =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

function mean(pixels: readonly Pixel[], fallback: Oklab): Oklab {
  if (pixels.length === 0) {
    return fallback;
  }
  let lightness = 0;
  let a = 0;
  let b = 0;
  for (const pixel of pixels) {
    lightness += pixel.lab[0];
    a += pixel.lab[1];
    b += pixel.lab[2];
  }
  return [lightness / pixels.length, a / pixels.length, b / pixels.length];
}

function nearest(lab: Oklab, centers: readonly Oklab[]): number {
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  centers.forEach((center, index) => {
    const d = distance(lab, center);
    if (d < bestDistance) {
      bestDistance = d;
      best = index;
    }
  });
  return best;
}

function cluster(pixels: readonly Pixel[]): Cluster[] {
  // Seeded from lightness quantiles, so a picture always gives the same colors.
  const byLightness = [...pixels].sort((a, b) => a.lab[0] - b.lab[0]);
  let centers = Array.from({ length: PICK.clusters }, (_, index) => {
    const at = Math.floor(((index + 0.5) * byLightness.length) / PICK.clusters);
    return byLightness[at]?.lab ?? [0, 0, 0];
  });
  let groups: Pixel[][] = [];
  for (let round = 0; round < PICK.iterations; round++) {
    groups = centers.map(() => []);
    for (const pixel of pixels) {
      groups[nearest(pixel.lab, centers)]?.push(pixel);
    }
    centers = groups.map((members, index) =>
      mean(members, centers[index] ?? [0, 0, 0])
    );
  }
  return centers.map((center, index) => ({
    center,
    members: groups[index] ?? [],
  }));
}

/** Merges clusters closer than the merge distance into the larger one. */
function merge(clusters: readonly Cluster[]): Cluster[] {
  const kept: Cluster[] = [];
  const bySize = [...clusters].sort(
    (a, b) => b.members.length - a.members.length
  );
  for (const candidate of bySize) {
    const twin = kept.find(
      (cluster) =>
        Math.sqrt(distance(cluster.center, candidate.center)) <
        PICK.mergeDistance
    );
    if (twin === undefined) {
      kept.push({ center: candidate.center, members: [...candidate.members] });
      continue;
    }
    twin.members.push(...candidate.members);
    twin.center = mean(twin.members, twin.center);
  }
  return kept;
}

/**
 * The picture's main colors, darkest first, each with the spot that shows it
 * best: k-means in OKLab, small clusters dropped, near-duplicates merged. No
 * model call; the same pixels always give the same result.
 */
export function pickImageColors(grid: PixelGrid): PickedColor[] {
  const pixels: Pixel[] = [];
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const at = (y * grid.width + x) * 4;
      if ((grid.data[at + 3] ?? 0) < 128) {
        continue;
      }
      pixels.push({
        x,
        y,
        lab: rgbToOklab(
          grid.data[at] ?? 0,
          grid.data[at + 1] ?? 0,
          grid.data[at + 2] ?? 0
        ),
      });
    }
  }
  if (pixels.length === 0) {
    return [];
  }
  const big = cluster(pixels).filter(
    (group) => group.members.length / pixels.length >= PICK.minShare
  );
  return merge(big)
    .sort((a, b) => a.center[0] - b.center[0])
    .map((group) => {
      let spot = group.members[0];
      let spotDistance = Number.POSITIVE_INFINITY;
      for (const member of group.members) {
        const d = distance(member.lab, group.center);
        if (d < spotDistance) {
          spotDistance = d;
          spot = member;
        }
      }
      return {
        x: ((spot?.x ?? 0) + 0.5) / grid.width,
        y: ((spot?.y ?? 0) + 0.5) / grid.height,
        hex: oklabToHex(group.center),
      };
    });
}
