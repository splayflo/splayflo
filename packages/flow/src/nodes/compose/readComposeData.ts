import { readCompositionScene } from "@splayflo/uikit/canvas-domain";
import { toMediaRef } from "@/assets/toMediaRef";
import { isRecord } from "@/utils/isRecord";
import type { ComposeRender, ComposeSceneFields, ImageMediaRef } from "./types";

const imageRef = (value: unknown): ImageMediaRef | null => {
  const ref = toMediaRef(value);
  return ref?.kind === "image" ? ref : null;
};

const readRender = (value: unknown): ComposeRender | null => {
  if (!isRecord(value)) {
    return null;
  }
  const image = imageRef(value.image);
  const clean = imageRef(value.clean);
  return image && clean ? { image, clean } : null;
};

/**
 * The node's own data, typed. `fields` is null when the stored scene does not
 * read (spec, "Where the scene lives"): nothing may write over it then.
 */
export function readComposeData(data: Record<string, unknown>): {
  fields: ComposeSceneFields | null;
  render: ComposeRender | null;
  renderKey: string | null;
} {
  const scene = readCompositionScene({
    version: 1,
    frame: data.frame,
    background: data.background,
    layers: [],
    marks: data.marks,
    tagsShown: data.tagsShown,
    sceneNote: data.sceneNote,
  });
  return {
    fields: scene
      ? {
          frame: scene.frame,
          background: scene.background,
          marks: scene.marks,
          tagsShown: scene.tagsShown,
          sceneNote: scene.sceneNote,
        }
      : null,
    render: readRender(data.render),
    renderKey: typeof data.renderKey === "string" ? data.renderKey : null,
  };
}
