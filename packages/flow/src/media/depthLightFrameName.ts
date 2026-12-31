import { localTimestampParts } from "./localTimestampParts";

/** `depth-light_<YYYY-MM-DD>_<HH-MM-SS>_<start|end>.png`, in local time. */
export function depthLightFrameName(
  finishedAt: number,
  moment: "start" | "end"
): string {
  const { date, time } = localTimestampParts(new Date(finishedAt));
  return `depth-light_${date}_${time}_${moment}.png`;
}
