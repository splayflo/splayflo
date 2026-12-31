import {
  clampModelView,
  readModelCrop,
  readModelLook,
  readModelNotes,
} from "@splayflo/uikit/canvas-domain";
import { toMediaRef } from "@/assets/toMediaRef";
import { toModelRef } from "./toModelRef";
import type { ModelViewNodeState } from "./types";

/** Model View's own data, typed. A value of the wrong type reads as null. */
export function readModelViewData(
  data: Record<string, unknown>
): Pick<
  ModelViewNodeState,
  | "view"
  | "look"
  | "model"
  | "viewRender"
  | "viewRenderKey"
  | "viewNotes"
  | "viewCrop"
> {
  const viewRender = toMediaRef(data.viewRender);
  return {
    view: clampModelView(data.view),
    look: readModelLook(data.look),
    model: toModelRef(data.model),
    viewRender: viewRender?.kind === "image" ? viewRender : null,
    viewRenderKey:
      typeof data.viewRenderKey === "string" ? data.viewRenderKey : null,
    viewNotes: readModelNotes(data.viewNotes),
    viewCrop: readModelCrop(data.viewCrop),
  };
}
