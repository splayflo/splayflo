import { POP_VIEWPORT_MARGIN_PX } from "@/components/InlineExpand/constants";
import {
  NODE_BODY_PAD_X_PX,
  NODE_SECTION_GAP_PX,
  NODE_SHELL_CONTROL_PX,
} from "@/components/NodeUI/Node/Node.tokens";
import {
  REPLACE_SOURCE_POP_STACK_WIDTH_PX,
  REPLACE_SOURCE_POP_WIDTH_PX,
} from "./constants";

/** Fit the image and its toolbar inside the shared pop's viewport margin. */
export function replaceSourcePopSize(
  source: { width: number; height: number },
  viewport: { w: number; h: number },
  chromeHeight?: number
): { w: number; h: number } {
  const inset = NODE_BODY_PAD_X_PX * 2 + 2;
  const availableWidth = viewport.w - POP_VIEWPORT_MARGIN_PX * 2;
  const availableHeight = viewport.h - POP_VIEWPORT_MARGIN_PX * 2;
  const aspect = source.width / source.height;
  let overhead =
    chromeHeight ?? inset + NODE_SHELL_CONTROL_PX + NODE_SECTION_GAP_PX;
  let w = Math.min(
    REPLACE_SOURCE_POP_WIDTH_PX,
    availableWidth,
    (availableHeight - overhead) * aspect + inset
  );
  if (chromeHeight === undefined && w < REPLACE_SOURCE_POP_STACK_WIDTH_PX) {
    overhead += NODE_SHELL_CONTROL_PX + NODE_SECTION_GAP_PX;
    w = Math.min(w, (availableHeight - overhead) * aspect + inset);
  }
  if (chromeHeight !== undefined) {
    w = Math.max(
      w,
      Math.min(REPLACE_SOURCE_POP_STACK_WIDTH_PX, availableWidth)
    );
  }
  return { w, h: Math.min(availableHeight, (w - inset) / aspect + overhead) };
}
