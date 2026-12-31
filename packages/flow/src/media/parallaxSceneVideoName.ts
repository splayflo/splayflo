import { localTimestampParts } from "./localTimestampParts";

/** `parallax-scene_<YYYY-MM-DD>_<HH-MM-SS>.mp4`, in local time. */
export function parallaxSceneVideoName(finishedAt: number): string {
  const { date, time } = localTimestampParts(new Date(finishedAt));
  return `parallax-scene_${date}_${time}.mp4`;
}
