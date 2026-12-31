import type {
  MeshySettingsValues,
  Model3dAxis,
  Model3dSettingsValues,
  Model3dTexture,
} from "@splayflo/uikit";
import { toMediaRef } from "@/assets/toMediaRef";
import { isRecord } from "@/utils/isRecord";
import { MODEL3D_MODEL_REFS } from "./constants";
import { isModel3dModelRef } from "./isModel3dModelRef";
import type { Model3dNodeState } from "./types";

const TEXTURES: readonly Model3dTexture[] = [
  "none",
  "fast",
  "standard",
  "detailed",
  "extreme",
];
const AXES: readonly Model3dAxis[] = ["+x", "-x", "+y", "-y"];

function readSettings(raw: unknown): Partial<Model3dSettingsValues> {
  const source = isRecord(raw) ? raw : {};
  const settings: Partial<Model3dSettingsValues> = {};
  if (typeof source.object === "string") {
    settings.object = source.object;
  }
  if (typeof source.textured === "boolean") {
    settings.textured = source.textured;
  }
  if (source.mesh === "quads" || source.mesh === "triangles") {
    settings.mesh = source.mesh;
  }
  if (
    source.faces === null ||
    (typeof source.faces === "number" && Number.isFinite(source.faces))
  ) {
    settings.faces = source.faces;
  }
  const texture = TEXTURES.find((item) => item === source.texture);
  if (texture !== undefined) {
    settings.texture = texture;
  }
  if (typeof source.pbr === "boolean") {
    settings.pbr = source.pbr;
  }
  if (typeof source.delight === "boolean") {
    settings.delight = source.delight;
  }
  if (typeof source.autoSize === "boolean") {
    settings.autoSize = source.autoSize;
  }
  if (source.forwardAxis === null) {
    settings.forwardAxis = null;
  }
  const axis = AXES.find((item) => item === source.forwardAxis);
  if (axis !== undefined) {
    settings.forwardAxis = axis;
  }
  if (typeof source.uvMap === "boolean") {
    settings.uvMap = source.uvMap;
  }
  return settings;
}

function readMeshySettings(raw: unknown): Partial<MeshySettingsValues> {
  const source = isRecord(raw) ? raw : {};
  const {
    targetPolycount,
    shouldTexture,
    textureModel,
    texturePrompt,
    poseMode,
  } = source;
  return {
    ...(typeof targetPolycount === "number" ||
    typeof targetPolycount === "string"
      ? { targetPolycount }
      : {}),
    ...(typeof shouldTexture === "boolean" ? { shouldTexture } : {}),
    ...(textureModel === "default" ||
    textureModel === "meshy-7" ||
    textureModel === "meshy-n1" ||
    textureModel === "meshy-6-lite"
      ? { textureModel }
      : {}),
    ...(typeof texturePrompt === "string" ? { texturePrompt } : {}),
    ...(poseMode === "" || poseMode === "a-pose" || poseMode === "t-pose"
      ? { poseMode }
      : {}),
  };
}

/** The 3D Model node's own data, typed. A value of the wrong type counts as unchosen. */
export function readModel3dData(
  data: Record<string, unknown>
): Pick<
  Model3dNodeState,
  "modelRef" | "settings" | "meshySettings" | "media"
> & { unlistedModel?: string } {
  const media = toMediaRef(data.media);
  return {
    // The settings panel needs a known schema. An unlisted ID still owns
    // the selection and must block submission until explicitly changed.
    ...(typeof data.modelRef === "string" &&
    data.modelRef &&
    !isModel3dModelRef(data.modelRef)
      ? { unlistedModel: data.modelRef }
      : {}),
    modelRef: isModel3dModelRef(data.modelRef)
      ? data.modelRef
      : MODEL3D_MODEL_REFS.sam,
    settings: readSettings(data.settings),
    meshySettings: readMeshySettings(data.meshySettings),
    media: media?.kind === "model" ? media : null,
  };
}
