import { toMediaRef } from "@splayflo/flow";

export function readTrimResult(data: Record<string, unknown>) {
  const media = toMediaRef(data.media);
  return media?.kind === "audio" || media?.kind === "video" ? media : undefined;
}
