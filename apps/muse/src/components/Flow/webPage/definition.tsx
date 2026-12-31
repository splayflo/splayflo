import {
  type FlowNodeDefinition,
  wireDepthLightFromDrag,
} from "@splayflo/flow";
import {
  WEB_PAGE_MAX_CARD_HEIGHT_PX,
  WEB_PAGE_WIDTH_PX,
} from "@splayflo/uikit";
import {
  WEB_PAGE_DEPTH_HANDLE,
  WEB_PAGE_PICTURE_HANDLE,
} from "@/components/Flow/constants";
import {
  WEB_PAGE_DEFAULT_CONVENTION,
  WEB_PAGE_HELP_TEXT,
  WEB_PAGE_UNDOABLE_KEYS,
} from "./constants";
import { WEB_PAGE_TAKEDOWN } from "./utils/webPageTakedown";
import { WebPageFlowNode } from "./WebPageFlowNode";

export const WEB_PAGE_DEFINITION = {
  kind: "webPage",
  title: "Web Page",
  pickerGroup: "Output",
  defaultPosition: { x: 560, y: 0 },
  initialWidth: WEB_PAGE_WIDTH_PX,
  initialHeight: WEB_PAGE_MAX_CARD_HEIGHT_PX,
  // The card hugs its content until the user resizes it (`cardFit: "manual"`).
  sizing: "hint",
  // No `page` until the first Publish mints its id.
  createState: () => ({
    kind: "webPage",
    name: "",
    nameCleared: false,
    helpText: WEB_PAGE_HELP_TEXT,
    convention: WEB_PAGE_DEFAULT_CONVENTION,
  }),
  // A Web Page pulled out of a node's output wires itself by Depth Preview's rule.
  wiresFromDrag: (drag) =>
    wireDepthLightFromDrag(drag, {
      pictureHandle: WEB_PAGE_PICTURE_HANDLE,
      depthHandle: WEB_PAGE_DEPTH_HANDLE,
    }),
  takedown: WEB_PAGE_TAKEDOWN,
  inputs: [WEB_PAGE_PICTURE_HANDLE, WEB_PAGE_DEPTH_HANDLE],
  outputs: [],
  undoableDataKeys: WEB_PAGE_UNDOABLE_KEYS,
  component: WebPageFlowNode,
} satisfies FlowNodeDefinition<Record<string, unknown>>;
