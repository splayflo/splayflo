import {
  SEGMENT_IMAGE_MODEL,
  SEGMENT_IMAGE_OPERATION,
  SEGMENT_IMAGE_SETTINGS,
} from "@splayflo/models/contracts/models/fal/sam3Image";
import type { SubmissionManifest } from "@splayflo/wire";

export function isSegmentImageManifest(manifest: SubmissionManifest) {
  return (
    manifest.modelRef === SEGMENT_IMAGE_MODEL &&
    manifest.operationId === SEGMENT_IMAGE_OPERATION &&
    manifest.outputModality === "image" &&
    manifest.conversation === undefined &&
    manifest.segmentationGuidance === undefined &&
    manifest.inputs.length === 2 &&
    manifest.inputs.some(
      (input) =>
        input.kind === "image" &&
        input.role === "sourceImage" &&
        input.fileIndex === 0
    ) &&
    manifest.inputs.some(
      (input) =>
        input.kind === "text" &&
        input.role === "prompt" &&
        input.origin === "user" &&
        input.text.trim().length > 0
    ) &&
    Object.entries(SEGMENT_IMAGE_SETTINGS).every(
      ([key, value]) =>
        manifest.settings.filter((setting) => setting.key === key).length ===
          1 &&
        manifest.settings.some(
          (setting) =>
            setting.key === key &&
            setting.value === value &&
            setting.origin === "explicit"
        )
    )
  );
}
