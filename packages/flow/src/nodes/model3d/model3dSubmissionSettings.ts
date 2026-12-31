import { MESHY_T25_TRIANGLES } from "@splayflo/models/contracts/models/fal/meshyT25";
import type { Model3dSettingsValues } from "@splayflo/uikit";
import {
  MODEL3D_MODEL_REFS,
  TRIPO_DEFAULTS,
  TRIPO_FAST_TEXTURE_VERSION,
} from "./constants";
import type { Model3dModelRef } from "./types";

/**
 * The settings a run sends, keyed as the contract names them. SAM's object goes
 * as the run's prompt, not here. Tripo always sends `quad`, `texture` and `pbr`
 * explicitly, so the job's stored settings say which file list the decoder
 * reads and a None is never billed as a textured run; More's four go only when
 * they differ from fal's defaults.
 */
export function model3dSubmissionSettings(
  modelRef: Model3dModelRef,
  settings: Partial<Model3dSettingsValues>
): Record<string, unknown> {
  if (modelRef === MODEL3D_MODEL_REFS.sam) {
    return { exportTexturedGlb: settings.textured ?? false };
  }
  if (modelRef === MODEL3D_MODEL_REFS.meshy) {
    const shouldTexture = settings.shouldTexture ?? true;
    return {
      targetPolycount: settings.targetPolycount ?? MESHY_T25_TRIANGLES.default,
      shouldTexture,
      ...(shouldTexture
        ? { textureModel: settings.textureModel ?? "default" }
        : {}),
      ...(settings.poseMode ? { poseMode: settings.poseMode } : {}),
    };
  }
  const texture = settings.texture ?? "standard";
  const sent: Record<string, unknown> = {
    quad: settings.mesh === "quads",
    texture: texture !== "none",
    pbr: texture !== "none" && (settings.pbr ?? TRIPO_DEFAULTS.pbr),
  };
  if (texture !== "none") {
    sent.textureQuality = texture;
  }
  if (texture === "fast") {
    sent.textureVersion = TRIPO_FAST_TEXTURE_VERSION;
  }
  if (settings.faces !== null && settings.faces !== undefined) {
    sent.faceLimit = settings.faces;
  }
  if (
    settings.delight !== undefined &&
    settings.delight !== TRIPO_DEFAULTS.delight
  ) {
    sent.delight = settings.delight;
  }
  if (
    settings.autoSize !== undefined &&
    settings.autoSize !== TRIPO_DEFAULTS.autoSize
  ) {
    sent.autoSize = settings.autoSize;
  }
  if (settings.forwardAxis !== null && settings.forwardAxis !== undefined) {
    sent.exportOrientation = settings.forwardAxis;
  }
  if (settings.uvMap !== undefined && settings.uvMap !== TRIPO_DEFAULTS.uvMap) {
    sent.exportUv = settings.uvMap;
  }
  return sent;
}
