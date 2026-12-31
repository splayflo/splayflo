import { MESHY_T25_TRIANGLES } from "@splayflo/models/contracts/models/fal/meshyT25";
import { checkMeshyT25Request } from "@splayflo/models/contracts/routing/checkMeshyT25Request";
import type { Model3dSettingsValues } from "@splayflo/uikit";
import {
  MODEL3D_FACE_LIMITS,
  MODEL3D_MESSAGES,
  MODEL3D_MODEL_REFS,
} from "./constants";
import type { Model3dModelRef } from "./types";

/**
 * The rules between settings are the node's, as the upscaler's are: fal's own
 * ranges are the contract's, how they depend on each other is a line of code
 * here. A refusal turns Run off; the saved value is never changed.
 */
export function checkModel3dSettings(
  modelRef: Model3dModelRef,
  settings: Partial<Model3dSettingsValues>
): { ok: true } | { ok: false; reason: string } {
  if (modelRef === MODEL3D_MODEL_REFS.meshy) {
    const target = settings.targetPolycount ?? MESHY_T25_TRIANGLES.default;
    if (
      typeof target !== "number" ||
      !Number.isInteger(target) ||
      target < MESHY_T25_TRIANGLES.min ||
      target > MESHY_T25_TRIANGLES.max
    ) {
      return {
        ok: false,
        reason: "Target triangles must be a whole number from 100 to 30,000.",
      };
    }
    const prompt =
      settings.shouldTexture !== false && settings.textureModel !== "meshy-n1"
        ? (settings.texturePrompt?.trim() ?? "")
        : "";
    const valid = checkMeshyT25Request(
      [],
      prompt ? [{ origin: "user", role: "prompt", text: prompt }] : []
    );
    return valid.ok ? { ok: true } : { ok: false, reason: valid.error };
  }
  if (modelRef === MODEL3D_MODEL_REFS.sam) {
    return (settings.object ?? "").trim() === ""
      ? { ok: false, reason: MODEL3D_MESSAGES.objectRequired }
      : { ok: true };
  }
  const faces = settings.faces;
  if (faces === null || faces === undefined) {
    return { ok: true };
  }
  if (
    !Number.isInteger(faces) ||
    faces < MODEL3D_FACE_LIMITS.min ||
    faces > MODEL3D_FACE_LIMITS.max
  ) {
    return { ok: false, reason: MODEL3D_MESSAGES.facesRule };
  }
  if (settings.mesh === "quads" && faces > MODEL3D_FACE_LIMITS.quadsMax) {
    return { ok: false, reason: MODEL3D_MESSAGES.quadsLimit };
  }
  return { ok: true };
}
