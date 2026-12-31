import { isRecord } from "@/components/Compositor/utils/isRecord";
import { PROCEDURAL_MOTION_PARAMETERS } from "@/components/NodeUI/presets/ProceduralMotion/constants";
import type { ProceduralMotionScene } from "@/components/NodeUI/presets/ProceduralMotion/ProceduralMotion.types";
import type {
  MotionBinding,
  MotionKey,
} from "@/components/NodeUI/presets/ProceduralMotion/timelineTypes";

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function readBinding(value: unknown, sandDrive: boolean): MotionBinding | null {
  if (
    !(isRecord(value) && finite(value.amount)) ||
    (value.source !== "low" &&
      value.source !== "high" &&
      !(sandDrive && value.source === "pitch")) ||
    (value.listenHz !== undefined &&
      !(
        value.source === "pitch" &&
        finite(value.listenHz) &&
        value.listenHz >= 110 &&
        value.listenHz <= 440
      )) ||
    (value.source === "pitch" && value.follow !== true) ||
    (value.follow !== undefined && !(sandDrive && value.follow === true)) ||
    (value.response !== "quick" && value.response !== "slow") ||
    typeof value.enabled !== "boolean"
  ) {
    return null;
  }
  return {
    source: value.source,
    ...(finite(value.listenHz) && { listenHz: value.listenHz }),
    ...(value.follow === true && { follow: true }),
    response: value.response,
    amount: Math.max(-1, Math.min(1, value.amount)),
    enabled: value.enabled,
  };
}

export function readMotionTracks(
  value: unknown
): NonNullable<ProceduralMotionScene["tracks"]> | null {
  if (!isRecord(value)) {
    return null;
  }
  const tracks: NonNullable<ProceduralMotionScene["tracks"]> = {};
  for (const [id, track] of Object.entries(value)) {
    const parameter = PROCEDURAL_MOTION_PARAMETERS.find(
      (item) => item.key === id
    );
    if (
      !(
        parameter &&
        isRecord(track) &&
        finite(track.value) &&
        Array.isArray(track.keys)
      )
    ) {
      return null;
    }
    const clamp = (v: number) =>
      Math.max(
        parameter.min / parameter.scale,
        Math.min(parameter.max / parameter.scale, v)
      );
    const keys: MotionKey[] = [];
    let previousTime = -1;
    for (const key of track.keys) {
      if (
        !(isRecord(key) && finite(key.value) && finite(key.time)) ||
        key.time < 0 ||
        key.time > 30 ||
        key.time <= previousTime ||
        (key.curve !== "hold" &&
          key.curve !== "linear" &&
          key.curve !== "smooth" &&
          key.curve !== "legacy-cosine")
      ) {
        return null;
      }
      keys.push({ time: key.time, value: clamp(key.value), curve: key.curve });
      previousTime = key.time;
    }
    const binding =
      track.binding === undefined
        ? undefined
        : readBinding(track.binding, id === "lowDrive" || id === "highDrive");
    if (binding === null) {
      return null;
    }
    tracks[parameter.key] = {
      value: clamp(track.value),
      keys,
      ...(binding && { binding }),
    };
  }
  return tracks;
}
