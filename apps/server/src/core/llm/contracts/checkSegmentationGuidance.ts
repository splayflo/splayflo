import type { OperationContract } from "@splayflo/models";
import type { SubmissionManifest } from "@splayflo/wire";
import type { CheckedImage } from "./types";

/** No provider defaults or coordinate rescaling may replace the submitted guidance. */
export function checkSegmentationGuidance(
  contract: OperationContract,
  manifest: SubmissionManifest,
  files: ReadonlyMap<number, CheckedImage>
): string | undefined {
  const declared =
    contract.binding.codec === "fal-json" && contract.binding.guidanceFields;
  const guidance = manifest.segmentationGuidance;
  if (!declared) {
    return guidance
      ? "This operation does not accept segmentation guidance"
      : undefined;
  }
  if (!guidance) {
    return manifest.inputs.some(
      (input) =>
        input.kind === "text" && input.role === "prompt" && input.text.trim()
    )
      ? undefined
      : "Segmentation needs an object prompt or spatial guidance";
  }
  const use = manifest.inputs.find(
    (input) => input.kind === "image" && input.role === "sourceImage"
  );
  const source = use?.kind === "image" ? files.get(use.fileIndex) : undefined;
  if (!source || source.convertedFrom) {
    return "Guidance needs an unchanged Source image";
  }
  for (const point of guidance.points) {
    if (point.x >= source.width || point.y >= source.height) {
      return "Guidance point is outside the Source image";
    }
  }
  for (const box of guidance.boxes) {
    if (box.xMax > source.width || box.yMax > source.height) {
      return "Guidance box is outside the Source image";
    }
  }
  const ids = new Set(
    [...guidance.points, ...guidance.boxes].map((entry) => entry.objectId)
  );
  for (const id of ids) {
    if (
      !(
        guidance.points.some((p) => p.objectId === id && p.label === 1) ||
        guidance.boxes.some((b) => b.objectId === id)
      )
    ) {
      return "Each guided object needs a foreground point or box";
    }
  }
  if (
    ids.size > 1 &&
    manifest.settings.find((s) => s.key === "multipleMasks")?.value !== true
  ) {
    return "Multiple guided objects require multiple mask output";
  }
  const maximum = manifest.settings.find((s) => s.key === "maxMasks")?.value;
  if (typeof maximum === "number" && ids.size > maximum) {
    return "Mask limit is below the number of guided objects";
  }
  return undefined;
}
