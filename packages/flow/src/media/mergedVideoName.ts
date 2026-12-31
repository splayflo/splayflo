import { localTimestampParts } from "./localTimestampParts";

/** `merged_<YYYY-MM-DD>_<HH-MM-SS>.mp4`, in local time. */
export function mergedVideoName(finishedAt: number): string {
  const { date, time } = localTimestampParts(new Date(finishedAt));
  return `merged_${date}_${time}.mp4`;
}
