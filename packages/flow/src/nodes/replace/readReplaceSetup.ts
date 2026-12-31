import {
  isReplaceSelectionTone,
  type Replacement,
  type ReplaceRegion,
} from "@splayflo/uikit/canvas-domain";
import { toMediaRef } from "@/assets/toMediaRef";
import { isRecord } from "@/utils/isRecord";
import { REPLACE_IMAGE_KIND } from "./constants";
import { readRegionPoints } from "./readRegionPoints";
import type { ReplaceSetup } from "./types";

/** Reject corrupt saved setups as a whole; never silently discard a paid run's target. */
export function readReplaceSetup(value: unknown): ReplaceSetup | null {
  if (
    !(
      isRecord(value) &&
      Array.isArray(value.regions) &&
      Array.isArray(value.pairs)
    )
  ) {
    return null;
  }
  const source = value.source === null ? null : toMediaRef(value.source);
  if (
    source === undefined ||
    (source !== null && source.kind !== REPLACE_IMAGE_KIND)
  ) {
    return null;
  }
  const regions: ReplaceRegion[] = [];
  const regionIds = new Set<string>();
  for (const item of value.regions) {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      !item.id ||
      regionIds.has(item.id) ||
      typeof item.name !== "string" ||
      typeof item.x !== "number" ||
      typeof item.y !== "number" ||
      typeof item.width !== "number" ||
      typeof item.height !== "number" ||
      ![item.x, item.y, item.width, item.height].every(Number.isFinite) ||
      item.x < 0 ||
      item.y < 0 ||
      item.width <= 0 ||
      item.height <= 0 ||
      item.x + item.width > 1 + Number.EPSILON ||
      item.y + item.height > 1 + Number.EPSILON
    ) {
      return null;
    }
    const points =
      item.points === undefined ? undefined : readRegionPoints(item.points);
    if (points === null) {
      return null;
    }
    const tone = item.tone;
    if (tone !== undefined && !isReplaceSelectionTone(tone)) {
      return null;
    }
    regions.push({
      ...(points && { points }),
      ...(tone && { tone }),
      id: item.id,
      name: item.name,
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
    });
    regionIds.add(item.id);
  }
  const pairs: Replacement[] = [];
  const pairIds = new Set<string>();
  for (const item of value.pairs) {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      !item.id ||
      pairIds.has(item.id) ||
      !(item.referenceId === null || typeof item.referenceId === "string") ||
      !(item.textOnly === undefined || typeof item.textOnly === "boolean") ||
      (item.textOnly === true && item.referenceId !== null) ||
      typeof item.note !== "string" ||
      typeof item.enabled !== "boolean"
    ) {
      return null;
    }
    let targetIds: string[];
    if (item.targetIds !== undefined && item.targetId !== undefined) {
      return null;
    }
    if (
      Array.isArray(item.targetIds) &&
      item.targetIds.every(
        (id: unknown): id is string => typeof id === "string" && id.length > 0
      ) &&
      new Set(item.targetIds).size === item.targetIds.length
    ) {
      targetIds = [...item.targetIds];
    } else if (
      item.targetIds === undefined &&
      (item.targetId === null ||
        (typeof item.targetId === "string" && item.targetId.length > 0))
    ) {
      targetIds = item.targetId === null ? [] : [item.targetId];
    } else {
      return null;
    }
    pairs.push({
      id: item.id,
      referenceId: item.referenceId,
      ...(item.textOnly === undefined ? {} : { textOnly: item.textOnly }),
      targetIds,
      note: item.note,
      enabled: item.enabled,
    });
    pairIds.add(item.id);
  }
  if (regions.length && !source) {
    return null;
  }
  return { source, regions, pairs };
}
