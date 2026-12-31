import type {
  InventoryConnection,
  ResolvedSetting,
  RoutingIssue,
} from "@splayflo/models/contracts/types";

/** Google's native API documents tighter reference combinations than fal's endpoint. */
export function omniReferenceWarnings(
  included: readonly InventoryConnection[],
  settings: readonly ResolvedSetting[]
): RoutingIssue[] {
  const images = included
    .filter((row) => row.datatype === "image")
    .flatMap((row) => row.values);
  const clips = included
    .filter((row) => row.datatype === "video")
    .flatMap((row) => row.values);
  const seconds = settings.find((setting) => setting.key === "duration")?.value;
  const limits: string[] = [];
  if (images.length > 6) {
    limits.push("up to 6 reference images");
  }
  if (clips.some((clip) => (clip.videoFacts?.durationMs ?? 0) > 3000)) {
    limits.push("up to 3 seconds per reference video");
  }
  if (clips.length > 1 && typeof seconds === "number" && seconds > 10) {
    limits.push("one reference video for outputs longer than 10 seconds");
  }
  return limits.length > 0
    ? [
        {
          code: "media_invalid",
          inputKeys: [],
          message: `These inputs fit fal’s published limits. Google documents ${limits.join(", ")} for Gemini Omni.`,
        },
      ]
    : [];
}
