import { DEPTH_ISSUE_TEXT } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  ClipGap,
  LoadedRow,
  LoadedScene,
  SceneFrame,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import type { SceneTiming } from "@/components/NodeUI/presets/ParallaxScene/render/findSceneGaps";
import { cameraNeedsDepth } from "./cameraNeedsDepth";
import { cameraNeedsDepthText } from "./cameraNeedsDepthText";
import { cameraPassText } from "./cameraPassText";
import { findCameraPass } from "./findCameraPass";
import { gapMessage } from "./gapMessage";

const rowName = (row: LoadedRow) => `Scene ${row.index} (${row.name})`;

/**
 * The scene's own warning for the status line, the first that applies
 * (spec, "Messages"): a solid layer hiding the layers after it; a moved
 * camera with no usable depth map (the only one that stops rendering, with
 * the map's reason after it when one is wired); a depth map not used; the
 * camera reaching a layer; a frame past the painting.
 */
export function sceneWarning({
  scene,
  frame,
  gap,
  timing,
}: {
  scene: LoadedScene;
  frame: SceneFrame;
  gap: ClipGap | null;
  timing: SceneTiming;
}): { text: string; blocksRender: boolean } | null {
  const warn = (text: string) => ({ text, blocksRender: false });

  let back = -1;
  for (const [index, row] of scene.rows.entries()) {
    if (row.kind === "layer") {
      back = index;
    }
  }
  const solid = scene.rows.find(
    (row, index) => row.kind === "layer" && row.solid && index < back
  );
  if (solid) {
    return warn(
      `${rowName(solid)} is solid and hides everything after it. Drag it to the bottom.`
    );
  }
  if (cameraNeedsDepth(frame)) {
    return {
      text: cameraNeedsDepthText(scene.depthIssue),
      blocksRender: true,
    };
  }
  if (scene.depthIssue) {
    return warn(DEPTH_ISSUE_TEXT[scene.depthIssue]);
  }
  const pass = findCameraPass(frame, timing);
  if (pass) {
    return warn(cameraPassText(pass.time, pass.layer.name));
  }
  if (gap) {
    return warn(gapMessage(gap));
  }
  return null;
}
