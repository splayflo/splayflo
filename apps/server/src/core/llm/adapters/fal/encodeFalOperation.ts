import type { OperationContract } from "@splayflo/models";
import { indexedReferenceName } from "@splayflo/models/contracts/routing/indexedReferenceName";
import { keyframeFrameIndex } from "@splayflo/models/contracts/routing/keyframeFrameIndex";
import type { SubmissionManifest } from "@splayflo/wire";
import { composeManifestPrompt } from "@/core/llm/contracts/composeManifestPrompt";
import type {
  CheckedImage,
  CheckedVideo,
  EncodedOperation,
  FalUpload,
} from "@/core/llm/contracts/types";
export function encodeFalOperation(
  contract: OperationContract,
  manifest: SubmissionManifest,
  files: ReadonlyMap<number, CheckedImage>,
  videos: ReadonlyMap<number, CheckedVideo> = new Map()
): EncodedOperation {
  const binding = contract.binding;
  if (binding.codec !== "fal-json") {
    throw new Error("Unsupported fal contract codec");
  }
  const body: Record<string, unknown> = {};
  const uploads: FalUpload[] = [];
  const keyframes: { image_url: string; frame_index: number }[] = [];
  for (const input of manifest.inputs) {
    if (input.kind === "text") {
      continue;
    }
    const field = binding.roleFields[input.role];
    if (!field) {
      throw new Error("Input role has no reviewed field");
    }
    if (input.kind === "cameraPath") {
      if (Object.hasOwn(body, field)) {
        throw new Error("Duplicate Camera");
      }
      body[field] = input.keyframes.map((pose) => ({ ...pose }));
    } else if (input.kind === "video") {
      const video = videos.get(input.fileIndex);
      if (!video) {
        throw new Error("Assigned video file is missing");
      }
      if (
        Object.hasOwn(body, field) ||
        (input.role !== "referenceVideos" &&
          uploads.some((upload) => upload.field === field))
      ) {
        throw new Error("Duplicate scalar video role");
      }
      uploads.push({
        field,
        video,
        ...(input.role === "referenceVideos" ? { append: true } : {}),
      });
    } else {
      const file = files.get(input.fileIndex);
      if (!file) {
        throw new Error("Assigned image file is missing");
      }
      if (input.role === "keyframes") {
        const duration = manifest.settings.find(
          (setting) => setting.key === "duration"
        )?.value;
        if (typeof duration !== "number") {
          throw new Error("Keyframes need a duration");
        }
        keyframes.push({
          image_url: file.dataUrl,
          frame_index: keyframeFrameIndex(input.time, duration),
        });
      } else if (input.role === "references") {
        const previous = body[field];
        const references = Array.isArray(previous) ? previous : [];
        body[field] = [
          ...references,
          binding.referenceFormat === "named"
            ? {
                image_url: file.dataUrl,
                ref_name: indexedReferenceName(references.length),
              }
            : file.dataUrl,
        ];
      } else {
        if (Object.hasOwn(body, field)) {
          throw new Error("Duplicate scalar image role");
        }
        body[field] =
          input.role === "sourceImage" && field === "image_urls"
            ? [file.dataUrl]
            : file.dataUrl;
      }
    }
  }
  if (keyframes.length > 0 && binding.roleFields.keyframes) {
    body[binding.roleFields.keyframes] = keyframes.sort(
      (a, b) => a.frame_index - b.frame_index
    );
  }
  for (const [role, input] of Object.entries(contract.inputs)) {
    const field = Object.entries(binding.roleFields).find(
      ([key]) => key === role
    )?.[1];
    if (
      input.minCount > 0 &&
      !(
        field &&
        (Object.hasOwn(body, field) ||
          uploads.some((upload) => upload.field === field))
      )
    ) {
      throw new Error(
        `Required assigned ${
          role === "sourceImage"
            ? "Source"
            : role === "sourceVideo"
              ? "Source video"
              : role
        } input is missing`
      );
    }
  }
  if (contract.textPolicy.kind === "prompt") {
    const prompt = composeManifestPrompt(manifest);
    const maxLength = contract.textPolicy.maxLength;
    const maxUtf8Bytes = contract.textPolicy.maxUtf8Bytes;
    if (
      maxUtf8Bytes !== undefined &&
      new TextEncoder().encode(prompt).length > maxUtf8Bytes
    ) {
      throw new Error(
        `The composed prompt exceeds ${maxUtf8Bytes} UTF-8 bytes`
      );
    }
    if (maxLength !== undefined && Array.from(prompt).length > maxLength) {
      throw new Error(`The composed prompt exceeds ${maxLength} characters`);
    }
    const field = binding.roleFields.prompt;
    if (!field) {
      throw new Error("Prompt has no reviewed field");
    }
    if (prompt || contract.textPolicy.blank === "empty-string") {
      body[field] = prompt;
    }
  }
  for (const setting of manifest.settings) {
    const field = binding.settingFields[setting.key];
    if (!field) {
      throw new Error("Setting has no reviewed field");
    }
    body[field] =
      setting.key === "duration" && binding.durationFormat === "string"
        ? String(setting.value)
        : setting.value;
  }
  if (manifest.segmentationGuidance) {
    if (!binding.guidanceFields) {
      throw new Error("Guidance has no reviewed binding");
    }
    body[binding.guidanceFields.points] =
      manifest.segmentationGuidance.points.map(({ x, y, label, objectId }) => ({
        x,
        y,
        label,
        object_id: objectId,
      }));
    body[binding.guidanceFields.boxes] =
      manifest.segmentationGuidance.boxes.map(
        ({ xMin, yMin, xMax, yMax, objectId }) => ({
          x_min: xMin,
          y_min: yMin,
          x_max: xMax,
          y_max: yMax,
          object_id: objectId,
        })
      );
  }
  if (binding.outputCountField) {
    body[binding.outputCountField] = 1;
  }
  return {
    kind: "fal-json",
    endpointId: binding.endpointId,
    body,
    ...(uploads.length > 0 ? { uploads } : {}),
  };
}
