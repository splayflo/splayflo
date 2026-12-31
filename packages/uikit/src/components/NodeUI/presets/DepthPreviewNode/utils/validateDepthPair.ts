import type { DepthPreviewInput } from "@/components/NodeUI/presets/DepthPreviewNode/DepthPreviewNode.types";

export function validateDepthPair(
  original: DepthPreviewInput,
  depth: DepthPreviewInput
): void {
  if (!original.pairId.trim() || original.pairId !== depth.pairId) {
    throw new Error(
      "Original and depth must describe the same frame and crop."
    );
  }
}
