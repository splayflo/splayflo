import { localTimestampParts } from "./localTimestampParts";

/** `compose_<YYYY-MM-DD>_<HH-MM-SS>[_clean].<webp|png>`, in local time. */
export function composeImageName(
  finishedAt: number,
  which: "marked" | "clean",
  mime: string
): string {
  const { date, time } = localTimestampParts(new Date(finishedAt));
  const extension = mime === "image/png" ? "png" : "webp";
  return `compose_${date}_${time}${which === "clean" ? "_clean" : ""}.${extension}`;
}
