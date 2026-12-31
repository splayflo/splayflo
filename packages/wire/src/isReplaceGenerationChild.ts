import type { GenerationChild } from "./generationTypes";

/** Validates the full marked-scene and clean-original layout of a decoded command. */
export function isReplaceGenerationChild(
  child: Pick<
    GenerationChild,
    "gen" | "originals" | "requirements" | "submission"
  >
): boolean {
  const { gen, originals, requirements, submission } = child;
  const { outputMime } = requirements;
  const format = submission.settings.find(({ key }) => key === "outputFormat");
  if (
    submission.outputModality !== "image" ||
    format?.origin !== "explicit" ||
    (format.value !== "png" &&
      format.value !== "jpeg" &&
      format.value !== "webp") ||
    outputMime !== `image/${format.value}`
  ) {
    return false;
  }
  const comparison = gen.inputMedia;
  const clean = comparison?.[0];
  const request = gen.request;
  if (
    !(
      comparison &&
      clean?.kind === "image" &&
      clean.mime === outputMime &&
      request
    )
  ) {
    return false;
  }
  // Providers visit manifest uses in order. The first image is the marked scene.
  const uses = submission.inputs.filter((input) => input.kind !== "text");
  const [marked, ...refs] = request.assets;
  if (
    !marked ||
    uses.length !== request.assets.length ||
    !uses.every(
      (input, index) =>
        input.kind === "image" &&
        input.inputKey === `replace:${index}` &&
        input.role === "references" &&
        input.fileIndex === index
    )
  ) {
    return false;
  }
  const references = refs.map(({ ref }) => ref.assetId);
  const comparisonHashes = [clean.assetId, ...references];
  const inputHashes = [clean.assetId, marked.ref.assetId, ...references];
  const inputIds = gen.inputAssetIds;
  return (
    originals.length === comparisonHashes.length &&
    comparison.length === comparisonHashes.length &&
    inputIds?.length === inputHashes.length &&
    comparison.every(
      (ref, index) =>
        ref.kind === "image" &&
        ref.assetId === comparisonHashes[index] &&
        ref.assetId === originals[index]
    ) &&
    inputHashes.every((hash, index) => hash === inputIds[index])
  );
}
