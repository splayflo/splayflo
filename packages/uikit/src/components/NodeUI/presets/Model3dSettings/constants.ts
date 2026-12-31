import type { Model3dAxis, Model3dTexture } from "./types";

export const MODEL3D_TEXTURE_LABELS = {
  none: "None",
  fast: "Fast",
  standard: "Standard",
  detailed: "Detailed",
  extreme: "Extreme",
} satisfies Record<Model3dTexture, string>;

export const MODEL3D_AXIS_OPTIONS = [
  "+x",
  "-x",
  "+y",
  "-y",
] satisfies readonly Model3dAxis[];

/** The Select's stand-in for "unset": an item cannot have an empty value. */
export const MODEL3D_AXIS_UNSET = "unset";

export const MODEL3D_FIELD_LABEL_CLASS = "text-meta text-muted-foreground";
