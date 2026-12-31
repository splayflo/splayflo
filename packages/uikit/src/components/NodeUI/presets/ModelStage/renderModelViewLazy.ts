import type { ModelLook, ModelView, ModelViewRender } from "./types";

/**
 * `renderModelView`, loaded on first use: the barrel exports this one, so
 * three.js reaches no page that never draws a model.
 */
export async function renderModelViewLazy(args: {
  bytes: ArrayBuffer;
  mediaType: string;
  view: ModelView;
  look: ModelLook;
}): Promise<ModelViewRender> {
  const { renderModelView } = await import("./renderModelView");
  return renderModelView(args);
}
