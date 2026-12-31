import { GROUP_TITLE_BAND_PX, MEDIA_NODE_WIDTH_PX } from "@splayflo/uikit";

/** The node kind. */
export const OBJECT3D_KIND = "object3d";

/** Every word the node writes. */
export const OBJECT3D_MESSAGES = {
  title: "3D Object",
  noFile: "No file yet",
  dropHint: "Drop a GLB or FBX here",
  pick: "Pick file",
  storing: "Storing the file…",
  notAModel: "Only GLB and binary FBX files can be used",
  tooLarge: "File is too large",
} satisfies Record<string, string>;

/** A square stage under the shared two-line header and its rule. */
export const OBJECT3D_CARD_SIZE = {
  width: MEDIA_NODE_WIDTH_PX,
  height: GROUP_TITLE_BAND_PX + 1 + MEDIA_NODE_WIDTH_PX,
};

/**
 * `accept` for the file picker: the extensions filter Finder's dialog, the
 * types the others. A hint, never a gate: `storeModelFile` reads the bytes.
 */
export const OBJECT3D_FILE_ACCEPT =
  ".glb,.fbx,model/gltf-binary,application/vnd.autodesk.fbx";
