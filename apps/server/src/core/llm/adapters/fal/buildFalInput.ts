import {
  type CameraKeyframe,
  type FalEndpoint,
  type FalModelEntry,
  pickFalEndpoint,
} from "@splayflo/models";
import { FAL_SETTING_ORDER } from "./constants";
import { formatFalDuration } from "./formatFalDuration";
import type { FalSettings } from "./types";

export function buildFalInput(
  entry: FalModelEntry,
  request: {
    prompt: string;
    images?: readonly string[];
    /** Selects the camera endpoint, which moves over the first image. */
    cameraTrajectory?: readonly CameraKeyframe[];
    settings: FalSettings;
  }
):
  | { ok: true; endpoint: FalEndpoint; input: Record<string, unknown> }
  | { ok: false; error: string } {
  const images = request.images ?? [];
  const trajectory = request.cameraTrajectory;
  // The node shows this same choice through `runVariantFor`.
  const endpoint = pickFalEndpoint(
    entry,
    images.length > 0,
    trajectory !== undefined
  );
  if (endpoint === undefined) {
    return {
      ok: false,
      error:
        trajectory === undefined
          ? `Model "${entry.id}" does not accept an input image`
          : `Model "${entry.id}" has no camera controls`,
    };
  }
  if (trajectory !== undefined && images.length === 0) {
    return { ok: false, error: "Camera controls need a start image" };
  }
  const image = trajectory === undefined ? entry.image : entry.camera;
  // A blank prompt on a camera path stays out of the request: fal's default
  // then freezes the scene and moves only the camera.
  const input: Record<string, unknown> =
    trajectory !== undefined && request.prompt.trim() === ""
      ? {}
      : { prompt: request.prompt };

  if (images.length > 0 && image !== undefined) {
    input[image.imageField] =
      image.imageField === "image_urls" ? [...images] : images[0];
  }

  if (trajectory !== undefined && entry.camera !== undefined) {
    input[entry.camera.trajectoryField] = trajectory.map(
      ({ time, azimuth, elevation, distance }) => ({
        time,
        azimuth,
        elevation,
        distance,
      })
    );
  }

  for (const key of FAL_SETTING_ORDER) {
    const field = endpoint.fields[key];
    const value = request.settings[key];
    if (field === undefined || value === undefined) {
      continue;
    }
    input[field] =
      key === "duration" && typeof value === "number"
        ? formatFalDuration(value, entry.durationFormat)
        : value;
  }

  // No `sync_mode`: with it fal inlines the image in a result it serves once,
  // so a dropped result read cannot be retried. Without it the result holds a
  // media URL and fal serves it again (measured 2026-09-16).
  if (entry.outputModality === "image" && endpoint.numImages) {
    input.num_images = 1;
  }

  return { ok: true, endpoint, input };
}
