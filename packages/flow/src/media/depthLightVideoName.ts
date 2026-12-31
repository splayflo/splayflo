import { localTimestampParts } from "./localTimestampParts";

/** `depth-light_<YYYY-MM-DD>_<HH-MM-SS>.mp4`, in local time. */
export function depthLightVideoName(finishedAt: number): string {
  const { date, time } = localTimestampParts(new Date(finishedAt));
  return `depth-light_${date}_${time}.mp4`;
}
