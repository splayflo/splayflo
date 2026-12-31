import { localTimestampParts } from "./localTimestampParts";

/** `parallax-scene_<YYYY-MM-DD>_<HH-MM-SS>_<start|end>.png`, in local time. */
export function parallaxSceneFrameName(
  finishedAt: number,
  moment: "start" | "end"
): string {
  const { date, time } = localTimestampParts(new Date(finishedAt));
  return `parallax-scene_${date}_${time}_${moment}.png`;
}
