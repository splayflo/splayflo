import { modelViewKey, readModelViewData } from "@splayflo/flow";

/**
 * Model View's View as a source serves it: the stored picture with its render
 * key, only while that key is the current one (the model's file, the angle,
 * the light and shading, and the render setup). Between a new version or angle and this device's render,
 * after a failed draw, and in a tab that does not draw, it serves nothing, so a
 * consumer never takes an old angle for the current one. With no model, nothing.
 */
export function readModelView(data: Record<string, unknown>) {
  const stored = readModelViewData(data);
  if (
    stored.model === null ||
    stored.viewRender === null ||
    stored.viewRenderKey !==
      modelViewKey(stored.model.assetId, stored.view, stored.look)
  ) {
    return undefined;
  }
  return { ...stored.viewRender, renderKey: stored.viewRenderKey };
}
