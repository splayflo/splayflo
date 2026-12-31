import { CAPTURE_FRAME_KIND } from "@/nodes/captureFrame/constants";
import { IMAGE_UPSCALE_KIND } from "@/nodes/imageUpscale/constants";
import { GENERATIVE_NODE_KINDS } from "@/nodes/llm/isGenerativeNodeKind";
import { MODEL3D_KIND } from "@/nodes/model3d/constants";
import { SEGMENT_IMAGE_KIND } from "@/nodes/segmentImage/constants";
import { VIDEO_UPSCALE_KIND } from "@/nodes/videoUpscale/constants";

/**
 * Kinds whose output is a retained History version. Cascades skip nodes
 * that already hold output. Copies keep the selected version.
 */
export const VERSIONED_OUTPUT_KINDS: readonly string[] = [
  ...GENERATIVE_NODE_KINDS,
  IMAGE_UPSCALE_KIND,
  SEGMENT_IMAGE_KIND,
  VIDEO_UPSCALE_KIND,
  MODEL3D_KIND,
  CAPTURE_FRAME_KIND,
];
