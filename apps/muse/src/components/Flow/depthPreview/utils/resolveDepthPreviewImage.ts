import {
  type FlowLlmCompletion,
  type FlowRunResult,
  isImageMediaRef,
  isRecord,
  type MediaRef,
  toMediaRef,
} from "@splayflo/flow";
import { museResolveSourcePayload } from "@/components/Flow/llm/museResolveSourcePayload";

export function resolveDepthPreviewImage(
  source: { id: string; data: unknown } | undefined,
  handle: string | null | undefined,
  runs: Record<string, FlowRunResult>,
  completions: Record<string, FlowLlmCompletion>
): Extract<MediaRef, { kind: "image" }> | undefined {
  if (!(source && isRecord(source.data))) {
    return undefined;
  }
  const media = toMediaRef(
    museResolveSourcePayload(
      { id: source.id, data: source.data },
      handle,
      runs,
      completions
    )
  );
  return media && isImageMediaRef(media) ? media : undefined;
}
