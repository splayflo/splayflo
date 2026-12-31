import type { CompositionScene } from "@splayflo/uikit";
import { fingerprintText } from "@/utils/fingerprintText";
import { COMPOSE_RENDER_VERSION } from "./constants";
import type { ComposeInput } from "./types";

/**
 * Names one render from what changes its pixels (spec, "Rendering and
 * freshness"): the frame, background, tags and marks, each layer's settings
 * in wire order with its image's asset (none while hidden), and the render
 * code's version. The scene note is not drawn, and a layer's id is its wire's
 * id, so neither counts.
 */
export function composeRenderKey(
  scene: CompositionScene,
  inputs: readonly Pick<ComposeInput, "edgeId" | "image">[]
): string {
  const assets = new Map(
    inputs.map((input) => [input.edgeId, input.image?.assetId ?? null])
  );
  return fingerprintText(
    JSON.stringify({
      version: COMPOSE_RENDER_VERSION,
      frame: scene.frame,
      background: scene.background,
      tagsShown: scene.tagsShown,
      marks: scene.marks,
      layers: scene.layers.map(({ id, ...settings }) => ({
        ...settings,
        assetId: settings.hidden ? null : (assets.get(id) ?? null),
      })),
    })
  );
}
