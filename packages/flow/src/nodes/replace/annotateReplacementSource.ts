import { MAX_INPUT_IMAGE_BYTES } from "@splayflo/models/contracts/imageInputLimits";
import { imageInputSizeError } from "@splayflo/models/contracts/imageInputSizeError";
import type { FlowStorage } from "@/storage/types";
import { drawReplacementMarks } from "./drawReplacementMarks";
import { encodeReplacementSource } from "./encodeReplacementSource";
import { readReplacementSource } from "./readReplacementSource";
import { replacementFormat } from "./replacementFormat";
import type { ReplaceImage, ReplacePlan } from "./types";

export async function annotateReplacementSource(
  plan: ReplacePlan,
  media: FlowStorage["media"]
): Promise<ReplaceImage> {
  const { source, blob } = await readReplacementSource(plan.source, media);
  const format = replacementFormat(source.mime);
  // Chromium's premultiplied WebP decode rounds low-alpha colors on every edit.
  const image = await createImageBitmap(blob, { premultiplyAlpha: "none" });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    if (
      image.width !== plan.source.width ||
      image.height !== plan.source.height
    ) {
      throw new Error("Source dimensions changed. Reconnect the image.");
    }
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("The source image could not be prepared.");
    }
    context.drawImage(image, 0, 0);
    drawReplacementMarks(context, plan);
    const marked = await encodeReplacementSource(canvas, format);
    if (marked.size > MAX_INPUT_IMAGE_BYTES) {
      throw new Error(
        imageInputSizeError(
          marked.size,
          MAX_INPUT_IMAGE_BYTES,
          "application",
          `Annotated ${format.toUpperCase()} replacement image at ${image.width}×${image.height}`
        )
      );
    }
    return {
      ...source,
      assetId: await media.put(marked),
      name: `replacement-source.${format === "jpeg" ? "jpg" : format}`,
      mime: marked.type,
      size: marked.size,
    };
  } finally {
    image.close();
  }
}
