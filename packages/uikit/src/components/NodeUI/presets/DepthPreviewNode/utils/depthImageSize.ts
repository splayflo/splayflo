import type {
  DepthImageSize,
  DepthPreviewInput,
} from "@/components/NodeUI/presets/DepthPreviewNode/DepthPreviewNode.types";

/** An image's pixel size: from metadata first, else from the loaded input. */
export function depthImageSize(
  size: DepthImageSize | undefined,
  input: DepthPreviewInput | undefined
): DepthImageSize | undefined {
  if (size) {
    return size;
  }
  if (input?.width !== undefined && input.height !== undefined) {
    return { width: input.width, height: input.height };
  }
  return;
}
