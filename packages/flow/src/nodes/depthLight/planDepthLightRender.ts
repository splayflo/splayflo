import {
  type DepthConvention,
  type DepthLighting,
  depthAspectsMatch,
} from "@splayflo/uikit";
import type { SceneDepthInput } from "@/nodes/parallaxScene/types";
import { DEPTH_LIGHT_TEXT } from "./constants";
import { depthLightKeys } from "./depthLightKeys";
import type { DepthLightPlan } from "./types";

/** Why a wire cannot feed the node, in its socket's words; null when it can. */
function blockOf(socket: string, input: SceneDepthInput): string | null {
  if (input.skipped === "loop") {
    return `${socket}: ${DEPTH_LIGHT_TEXT.loop}`;
  }
  if (input.skipped === "datatype") {
    return `${socket}: ${DEPTH_LIGHT_TEXT.datatype}`;
  }
  if (input.several) {
    return `${socket}: ${DEPTH_LIGHT_TEXT.collection}`;
  }
  return null;
}

/**
 * What the node can render now, or why not (spec, "Render node"). Nothing
 * wired on either socket is empty; a wire that cannot feed it blocks; a wire
 * still waiting for its image waits, so a cascade runs the node upstream
 * first; a picture and a map of different shapes block.
 */
export function planDepthLightRender({
  picture,
  depth,
  convention,
  lighting,
}: {
  picture: SceneDepthInput | null;
  depth: SceneDepthInput | null;
  convention: DepthConvention;
  lighting: DepthLighting | null;
}): DepthLightPlan {
  if (picture === null || depth === null) {
    return { kind: "empty" };
  }
  const error = blockOf("Picture", picture) ?? blockOf("Depth map", depth);
  if (error !== null) {
    return { kind: "blocked", error };
  }
  if (picture.image === null) {
    return { kind: "waiting", message: DEPTH_LIGHT_TEXT.waitingPicture };
  }
  if (depth.image === null) {
    return { kind: "waiting", message: DEPTH_LIGHT_TEXT.waitingDepth };
  }
  if (
    !depthAspectsMatch(
      picture.image.width,
      picture.image.height,
      depth.image.width,
      depth.image.height
    )
  ) {
    return {
      kind: "blocked",
      error: `${DEPTH_LIGHT_TEXT.shapes}: picture ${picture.image.width} × ${picture.image.height} · depth map ${depth.image.width} × ${depth.image.height}`,
    };
  }
  return {
    kind: "ready",
    picture: picture.image,
    depth: depth.image,
    ...depthLightKeys({
      picture: picture.image,
      depth: depth.image,
      convention,
      lighting,
    }),
  };
}
