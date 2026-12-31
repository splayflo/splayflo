import { MESHY_T25_CONTRACT_ID } from "@splayflo/models/contracts/models/fal/meshyT25";
import type { OperationContract } from "@splayflo/models";
import type { SubmissionManifest } from "@splayflo/wire";
import { webpDataUrlToPng } from "@/core/llm/adapters/openrouter/media/webpDataUrlToPng";
import { MeshyPictureFailure } from "./meshyPictureFailure";
import { readImageAlpha } from "./readImageAlpha";
import type { CheckedImage } from "./types";
/** Only declared conversions run; original and converted facts both survive admission. */
export async function convertSubmissionFiles(
  contract: OperationContract,
  manifest: SubmissionManifest,
  original: ReadonlyMap<number, CheckedImage>
): Promise<Map<number, CheckedImage>> {
  const files = new Map(original);
  for (const input of manifest.inputs) {
    if (input.kind !== "image") {
      continue;
    }
    const file = files.get(input.fileIndex);
    if (
      !file ||
      file.mime !== "image/webp" ||
      !contract.binding.conversions.some(
        (conversion) =>
          conversion.id === "webp-to-png" &&
          conversion.version === 1 &&
          conversion.roles.includes(input.role)
      )
    ) {
      continue;
    }
    if (
      contract.binding.codec !== "openrouter-image-json" &&
      contract.binding.codec !== "fal-json"
    ) {
      throw new Error("Conversion has no reviewed binding");
    }
    const dataUrl = await webpDataUrlToPng(file.dataUrl);
    if (!dataUrl.startsWith("data:image/png;base64,")) {
      throw new Error("WebP conversion failed");
    }
    const bytes = Buffer.from(
      dataUrl.slice("data:image/png;base64,".length),
      "base64"
    );
    const meshy = contract.contractId === MESHY_T25_CONTRACT_ID;
    const cap = contract.constraints.sourceImage?.provider.maxBytes;
    if (meshy && cap?.kind === "known" && bytes.length > cap.value) {
      throw new MeshyPictureFailure("model3d_converted_bytes");
    }
    const image = new Bun.Image(bytes, { autoOrient: false });
    const metadata = await image.metadata();
    await image.png().toBuffer();
    if (
      metadata.format !== "png" ||
      metadata.width !== file.width ||
      metadata.height !== file.height
    ) {
      throw new Error("Conversion changed image dimensions");
    }
    const alpha = readImageAlpha(bytes, "image/png");
    if (meshy && file.alpha === true && !alpha) {
      throw new MeshyPictureFailure("model3d_picture_type");
    }
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    files.set(input.fileIndex, {
      dataUrl,
      sha256: `sha256:${Buffer.from(digest).toString("hex")}`,
      mime: "image/png",
      bytes: bytes.length,
      width: metadata.width,
      height: metadata.height,
      alpha,
      convertedFrom: { ...file },
    });
  }
  return files;
}
