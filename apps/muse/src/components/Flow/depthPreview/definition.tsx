import type { FlowNodeDefinition } from "@splayflo/flow";
import {
  DEPTH_PREVIEW_MAX_CARD_HEIGHT_PX,
  DEPTH_PREVIEW_WIDTH_PX,
} from "@splayflo/uikit";
import {
  DEPTH_PREVIEW_DEPTH_HANDLE,
  DEPTH_PREVIEW_ORIGINAL_HANDLE,
} from "@/components/Flow/constants";
import {
  DEFAULT_DEPTH_PREVIEW_SETTINGS,
  DEPTH_PREVIEW_UNDOABLE_KEYS,
} from "./constants";
import { DepthPreviewFlowNode } from "./DepthPreviewFlowNode";
import { wireDepthPreviewFromDrag } from "./utils/wireDepthPreviewFromDrag";

export const DEPTH_PREVIEW_DEFINITION = {
  kind: "depthPreview",
  title: "Depth Preview",
  pickerGroup: "Output",
  defaultPosition: { x: 560, y: 0 },
  initialWidth: DEPTH_PREVIEW_WIDTH_PX,
  initialHeight: DEPTH_PREVIEW_MAX_CARD_HEIGHT_PX,
  // The card hugs its content until the user resizes it, which writes
  // `cardFit: "manual"`; a pinned size would leave dead area below a short card.
  sizing: "hint",
  createState: () => ({
    kind: "depthPreview",
    name: "",
    nameCleared: false,
    helpText: "Explore an image with its matching depth map.",
    ...DEFAULT_DEPTH_PREVIEW_SETTINGS,
  }),
  wiresFromDrag: wireDepthPreviewFromDrag,
  inputs: [DEPTH_PREVIEW_ORIGINAL_HANDLE, DEPTH_PREVIEW_DEPTH_HANDLE],
  outputs: [],
  undoableDataKeys: DEPTH_PREVIEW_UNDOABLE_KEYS,
  component: DepthPreviewFlowNode,
} satisfies FlowNodeDefinition<Record<string, unknown>>;
