import type {
  ModelLook,
  ModelNote,
  ModelRect,
  ModelView,
  renderModelView,
} from "@splayflo/uikit";
import type { ImageRef, ModelRef } from "@/nodes/modelView/types";

/**
 * The node's own data: Model View's keys, read by the same reader, with the
 * file itself in `model`, synced, where Model View keeps its source's.
 */
export type Object3dNodeState = {
  kind: "object3d";
  name: string;
  nameCleared: boolean;
  /** The angle and lens: synced, undoable. */
  view: ModelView;
  /** The light and shading the stage draws in: synced, undoable. */
  look: ModelLook;
  /** The file a person brought: synced. */
  model: ModelRef | null;
  /** The View PNG's ref; its file is stored `deviceOnly` (local). */
  viewRender: ImageRef | null;
  viewRenderKey: string | null;
  /** What the View's file needs said under the picture (local, with the picture). */
  viewNotes: ModelNote[];
  /** Where the View was cut from its square frame, as shares (local, with the picture). */
  viewCrop: ModelRect | null;
};

export type Object3dNodeConfig = {
  /** The file, on the File row's right edge. */
  modelOutHandle: string;
  /** The View picture. */
  viewOutHandle: string;
  /** A file that could not be stored: what went wrong, for a toast. */
  notify?: (message: string) => void;
  /** Draws a View. The app's is uikit's `renderModelView`; a test passes a stand-in. */
  renderModelView?: typeof renderModelView;
};
