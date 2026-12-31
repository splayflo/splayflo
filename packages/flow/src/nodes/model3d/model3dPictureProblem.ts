import { MAX_INPUT_IMAGE_BYTES } from "@splayflo/models/contracts/imageInputLimits";
import {
  MESHY_T25_MAX_BYTES,
  MESHY_T25_MAX_PIXELS,
  MESHY_T25_MODEL,
} from "@splayflo/models/contracts/models/fal/meshyT25";
import { model3dDiagnosticMessage } from "@splayflo/wire";
import { MODEL3D_MESSAGES } from "./constants";
import type { Model3dModelRef, Model3dSource } from "./types";

export function model3dPictureProblem(
  source: Model3dSource,
  model: Model3dModelRef
): string | null {
  if (source.kind === "multiple") {
    return MODEL3D_MESSAGES.multiplePictures;
  }
  if (source.kind === "collection") {
    return MODEL3D_MESSAGES.collection;
  }
  if (source.kind !== "picture" || model !== MESHY_T25_MODEL) {
    return null;
  }
  const { mime, size, width, height } = source.image;
  if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) {
    return model3dDiagnosticMessage("model3d_picture_type");
  }
  if (width <= 0 || height <= 0 || width * height > MESHY_T25_MAX_PIXELS) {
    return model3dDiagnosticMessage("model3d_picture_dimensions");
  }
  if (mime !== "image/webp" && size > MESHY_T25_MAX_BYTES) {
    return model3dDiagnosticMessage("model3d_picture_bytes");
  }
  return size > MAX_INPUT_IMAGE_BYTES
    ? "Picture is over 24 MiB. Use a smaller image."
    : null;
}
