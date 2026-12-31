import { DEPTH_PREVIEW_WIDTH_PX } from "@/components/NodeUI/presets/DepthPreviewNode/constants";

/** Width of the hugging card, Depth Preview's; keep in step with its `w-[26rem]` class. */
export const WEB_PAGE_WIDTH_PX = DEPTH_PREVIEW_WIDTH_PX;

/** Layout hint for a square stage, Muse header, encoding, warning and status. */
export const WEB_PAGE_MAX_CARD_HEIGHT_PX = 698;

/** Every word the card shows of its own. */
export const WEB_PAGE_WORDS = {
  title: "Web Page",
  unpublished: "Not published",
  publishing: "Publishing…",
  unpublishing: "Taking the page down…",
  changed: "The picture, depth map or encoding changed since publishing",
  unreadable: "This page's record can't be read",
  publish: "Publish",
  publishAgain: "Publish again",
  unpublish: "Unpublish",
  confirmUnpublish: "Take the page down?",
  cancel: "Cancel",
  copyLink: "Copy link",
  openLink: "Open page",
  swapInputs: "Swap picture and depth map",
  connect: "Connect a picture and its depth map",
  shapesDiffer: "Shapes don't match",
  /** The shape warning's detail: "Picture W × H · depth map W × H". */
  pictureSize: "Picture",
  depthSize: "depth map",
  pictureRow: "Picture",
  depthRow: "Depth map",
  waitingPicture: "Waiting for picture",
  connectPicture: "Connect a picture",
  waitingDepth: "Waiting for depth map",
  connectDepth: "Connect its depth map",
  encoding: "Depth map encoding",
  /** The room's accessible name, before the picture's name. */
  roomOf: "The room from",
  stageFailed: "Could not draw the room from this pair.",
  statusHint:
    "Wire a picture and its depth map, then publish the room as a page.",
  headerPublishFailed: "Publish failed",
  headerUnreadable: "Record unreadable",
  headerPublishing: "Publishing",
  headerUnpublishing: "Unpublishing",
  headerPublished: "Published",
  headerChanged: "Changed since publishing",
  headerReady: "Ready to publish",
  headerAwaiting: "Awaiting paired images",
} satisfies Record<string, string>;
