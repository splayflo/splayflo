import {
  MEDIA_NODE_MAX_CARD_HEIGHT_PX,
  MEDIA_NODE_WIDTH_PX,
} from "@splayflo/uikit";
import type { Node, XYPosition } from "@xyflow/react";
import { GROUP_KIND } from "@/nodes/group/constants";
import { OBJECT3D_CARD_SIZE } from "@/nodes/object3d/constants";
import {
  TEXT_EDITOR_INITIAL_HEIGHT,
  TEXT_EDITOR_INITIAL_WIDTH,
} from "@/nodes/textEditor/constants";
import { detachNodeFromFrame } from "@/utils/detachNodeFromFrame/detachNodeFromFrame";
import { frameOverlappingNode } from "@/utils/frameOverlappingNode/frameOverlappingNode";
import { getNodeKind } from "@/utils/getNodeKind";
import { MEDIA_IMPORT_GRID_GAP_PX } from "./constants";
import { importGridPositions } from "./importGridPositions";
import { screenMediaFiles } from "./screenMediaFiles";
import type { ImportedFileKind, RejectedFile } from "./types";

export type MediaImportPlan = {
  accepted: File[];
  /** Parallel to `accepted`. */
  kinds: ImportedFileKind[];
  rejected: RejectedFile[];
  /** Parallel to `accepted`. */
  positions: XYPosition[];
  /** The frame every imported node joins, or null for a new frame / no frame. */
  joinFrameId: string | null;
};

const MEDIA_CELL = {
  width: MEDIA_NODE_WIDTH_PX,
  height: MEDIA_NODE_MAX_CARD_HEIGHT_PX,
};

const TEXT_CELL = {
  width: TEXT_EDITOR_INITIAL_WIDTH,
  height: TEXT_EDITOR_INITIAL_HEIGHT,
};

/** One uniform cell per batch: the larger card on each axis wins. */
function batchCell(kinds: readonly ImportedFileKind[]): {
  width: number;
  height: number;
} {
  const cells = [
    ...(kinds.includes("media") ? [MEDIA_CELL] : []),
    ...(kinds.includes("text") ? [TEXT_CELL] : []),
    ...(kinds.includes("model") ? [OBJECT3D_CARD_SIZE] : []),
  ];
  return {
    width: Math.max(...cells.map((cell) => cell.width)),
    height: Math.max(...cells.map((cell) => cell.height)),
  };
}

/**
 * Everything the importer decides before it touches storage or React.
 *
 * A drop on open canvas lands where the pointer let go, even over existing
 * cards: an overlap is in plain sight and one drag fixes it. Sliding the batch
 * off the cards in its way used to carry it up to 1280 px down-right on a
 * crowded canvas, off-screen, and into whatever frame it walked into.
 *
 * Membership is read from the batch's origin, so what joins matches what is on
 * screen.
 */
export function planMediaImport({
  files,
  origin,
  nodes,
  targetNodeId,
  acceptText = false,
  acceptModel = false,
}: {
  files: readonly File[];
  origin: XYPosition;
  nodes: readonly Node[];
  targetNodeId?: string;
  /** When true, text files pass screening and become text editors. */
  acceptText?: boolean;
  /** When true, GLB and FBX files pass screening and become 3D Objects. */
  acceptModel?: boolean;
}): MediaImportPlan {
  const { accepted, kinds, rejected } = screenMediaFiles(files, {
    acceptText,
    acceptModel,
  });
  if (accepted.length === 0) {
    return { accepted, kinds, rejected, positions: [], joinFrameId: null };
  }
  const cell = batchCell(kinds);

  const target =
    targetNodeId === undefined
      ? undefined
      : nodes.find((node) => node.id === targetNodeId);

  const frames = nodes.filter((node) => getNodeKind(node) === GROUP_KIND);
  const targetFrame =
    target?.parentId === undefined
      ? null
      : (frames.find((frame) => frame.id === target.parentId) ?? null);

  // A node inside a frame stores its position RELATIVE to that frame (React
  // Flow's child-position contract), while `origin` and every downstream grid
  // computation here are absolute. Rebase to absolute before laying out the
  // grid, or every sibling in the batch lands off by the frame's own offset —
  // and `attachNodeToFrame` would then subtract that offset a second time.
  // If `parentId` names a frame that isn't in `nodes`, there is nothing to
  // rebase against, so fall back to the position as-is.
  const gridOrigin =
    target === undefined
      ? origin
      : targetFrame === null
        ? target.position
        : detachNodeFromFrame(target, targetFrame).position;

  const positions = importGridPositions({
    count: accepted.length,
    origin: gridOrigin,
    cell,
    gap: MEDIA_IMPORT_GRID_GAP_PX,
  });

  // A targeted drop takes the target's own frame, wherever its grid reaches.
  const joinFrameId =
    target === undefined
      ? (frameOverlappingNode({ position: gridOrigin, measured: cell }, frames)
          ?.id ?? null)
      : (targetFrame?.id ?? null);

  return { accepted, kinds, rejected, positions, joinFrameId };
}
