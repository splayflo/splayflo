import { isRecord } from "@/utils/isRecord";
import type { EditArrangement, VideoPlacement } from "./types";

/** Never turn a broken saved arrangement into an apparently valid straight cut. */
export function readEditArrangement(value: unknown): EditArrangement | null {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !Array.isArray(value.wires) ||
    !Array.isArray(value.tracks) ||
    !value.tracks.length
  ) {
    return null;
  }
  const { fps } = value;
  if (
    fps !== undefined &&
    !(typeof fps === "number" && Number.isFinite(fps) && fps > 0)
  ) {
    return null;
  }
  const wires = new Set<string>();
  for (const id of value.wires) {
    if (typeof id !== "string" || !id.trim() || wires.has(id)) {
      return null;
    }
    wires.add(id);
  }
  const inRange = (v: unknown, min: number, max: number): v is number =>
    typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
  const ids = new Set<string>();
  const trackIds = new Set<string>();
  const tracks: EditArrangement["tracks"][number][] = [];
  for (const track of value.tracks) {
    if (
      !isRecord(track) ||
      typeof track.hidden !== "boolean" ||
      typeof track.muted !== "boolean" ||
      !Array.isArray(track.clips)
    ) {
      return null;
    }
    const { id } = track;
    if (id !== undefined) {
      if (typeof id !== "string" || !id.trim() || trackIds.has(id)) {
        return null;
      }
      trackIds.add(id);
    }
    const clips: VideoPlacement[] = [];
    let end = 0;
    for (const item of track.clips) {
      if (!isRecord(item)) {
        return null;
      }
      const {
        id,
        edgeId,
        start,
        offset,
        length,
        speed,
        tailTrim,
        muted,
        volume,
        x,
        y,
        scale,
        opacity,
      } = item;
      if (
        typeof id !== "string" ||
        !id.trim() ||
        ids.has(id) ||
        typeof edgeId !== "string" ||
        !wires.has(edgeId) ||
        typeof start !== "number" ||
        !Number.isSafeInteger(start) ||
        start < end ||
        typeof length !== "number" ||
        !Number.isSafeInteger(length) ||
        length < 1 ||
        !Number.isSafeInteger(start + length) ||
        !inRange(offset, 0, Number.MAX_SAFE_INTEGER) ||
        !inRange(speed, 0.25, 4) ||
        (tailTrim !== undefined &&
          (!inRange(tailTrim, 0, speed) || tailTrim >= speed)) ||
        !inRange(volume, 0, 2) ||
        typeof muted !== "boolean" ||
        !inRange(x, 0, 1) ||
        !inRange(y, 0, 1) ||
        !inRange(scale, 0.1, 1) ||
        !inRange(opacity, 0, 1)
      ) {
        return null;
      }
      ids.add(id);
      end = start + length;
      clips.push({
        id,
        edgeId,
        start,
        length,
        offset,
        speed,
        ...(tailTrim && { tailTrim }),
        volume,
        muted,
        x,
        y,
        scale,
        opacity,
      });
    }
    tracks.push({
      ...(id && { id }),
      hidden: track.hidden,
      muted: track.muted,
      clips,
    });
  }
  return {
    version: 1,
    ...(fps !== undefined && { fps }),
    wires: [...wires],
    tracks,
  };
}
