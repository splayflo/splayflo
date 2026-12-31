import type {
  ModelLook,
  ModelNote,
  ModelRect,
  ModelStage,
  ModelView,
  renderModelView,
} from "@splayflo/uikit";
import type { ComponentProps, ReactNode } from "react";
import type { MediaRef } from "@/assets/types";
import type { ResolveSourcePayload } from "@/nodes/videoUpscale/types";

export type ModelRef = Extract<MediaRef, { kind: "model" }>;
export type ImageRef = Extract<MediaRef, { kind: "image" }>;

/** The node's own data. */
export type ModelViewNodeState = {
  kind: "modelView";
  name: string;
  nameCleared: boolean;
  /** The angle and lens: synced, undoable. */
  view: ModelView;
  /** The light and shading, drawn in the live view and into the View: synced, undoable. */
  look: ModelLook;
  /** The source's model as this device last read it (local). */
  model: ModelRef | null;
  /** The View PNG's ref; its file is stored `deviceOnly` (local). */
  viewRender: ImageRef | null;
  viewRenderKey: string | null;
  /** What the View's file needs said under the picture (local, with the picture). */
  viewNotes: ModelNote[];
  /** Where the View was cut from its square frame, as shares (local, with the picture). */
  viewCrop: ModelRect | null;
};

export type DrawOutcome = { ok: true } | { ok: false; error: string };

export type ModelViewNodeConfig = {
  /** A presentation can show a recorded turn in the native card's stage. */
  renderStage?: (
    id: string,
    stage: ComponentProps<typeof ModelStage>
  ) => ReactNode;
  inHandle: string;
  /** The View picture. */
  outHandle: string;
  /** The Model passed on, on the Model row's right edge. */
  passHandle: string;
  resolveSourcePayload: ResolveSourcePayload;
  /** Draws a View. The app's is uikit's `renderModelView`; a test passes a stand-in. */
  renderModelView?: typeof renderModelView;
};
