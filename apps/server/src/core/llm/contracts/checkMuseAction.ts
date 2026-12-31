import { supportsMuseAction } from "@splayflo/models/contracts/routing/supportsMuseAction";
import type { RoutingRegistry } from "@splayflo/models/contracts/types";
import { settingValueInDomain } from "@splayflo/models/contracts/validation/settingValueInDomain";
import type { SubmissionManifest } from "@splayflo/wire";
import { selectAction } from "./museActionPolicy";
import type { CheckedImage } from "./types";

/**
 * Legacy Muse requests predate the optional discriminator. Their reserved
 * input keys still narrow the same operations. A general Generate request
 * has its own admission checks and cannot acquire permission from an action.
 */
export function checkMuseAction(
  registry: RoutingRegistry,
  manifest: SubmissionManifest,
  files?: ReadonlyMap<number, CheckedImage>
): string | undefined {
  const [prompt, ...images] = manifest.inputs;
  const legacyReplace = manifest.inputs.some((input) =>
    input.inputKey.startsWith("replace:")
  );
  const legacyFind =
    manifest.outputModality === "text" &&
    prompt?.inputKey === "authored:user" &&
    images[0]?.inputKey === "source";
  const action =
    manifest.action ??
    (legacyReplace ? "replace" : legacyFind ? "findObjects" : undefined);
  if (!action) {
    return;
  }
  const label = action === "replace" ? "Replace" : "Find objects";
  const choice = selectAction(registry, action);
  if (choice.status !== "configured") {
    return choice.status === "off"
      ? `${label} is disabled.`
      : `${label} has no compatible configured operation.`;
  }
  if (
    manifest.conversation ||
    manifest.segmentationGuidance ||
    prompt?.kind !== "text" ||
    prompt.origin !== "user" ||
    !prompt.text.trim()
  ) {
    return `${label} requires one prompt and image input.`;
  }
  if (action === "findObjects") {
    const [image] = images;
    if (
      legacyReplace ||
      choice.operation.modelRef !== manifest.modelRef ||
      choice.operation.operationId !== manifest.operationId ||
      images.length !== 1 ||
      image?.kind !== "image" ||
      image.role !== "messageImages" ||
      image.fileIndex !== 0 ||
      manifest.settings.length !== 0
    ) {
      return "Find objects requires the configured vision operation and one image.";
    }
    return;
  }
  const operation = registry
    .lookupApprovedModel(manifest.modelRef)
    ?.operations.find((op) => op.operationId === manifest.operationId);
  const role = operation?.inputs.references;
  if (
    !(
      operation &&
      operation.contract.contractId === manifest.contract.contractId &&
      operation.contract.fingerprint === manifest.contract.fingerprint &&
      operation.contract.revision === manifest.contract.revision &&
      role &&
      (role.maxCount.kind !== "known" ||
        images.length <= role.maxCount.value) &&
      (role.hostMaxCount?.kind !== "known" ||
        images.length <= role.hostMaxCount.value) &&
      supportsMuseAction(operation, "replace") &&
      images.length &&
      images.every(
        (input, index) =>
          input.kind === "image" &&
          input.role === "references" &&
          input.fileIndex === index &&
          input.inputKey === `replace:${index}`
      )
    )
  ) {
    return "Replace requires a compatible editor and an ordered marked source.";
  }
  const format = manifest.settings.find(
    (setting) => setting.key === "outputFormat"
  );
  if (
    !format ||
    (files && files.get(0)?.mime !== `image/${format.value}`) ||
    manifest.settings.some((setting) => {
      const domain = operation.settings[setting.key];
      return (
        setting.origin !== "explicit" ||
        !["outputFormat", "imageSize", "imageResolution"].includes(
          setting.key
        ) ||
        !(
          domain?.allowedOrigins.includes("explicit") &&
          settingValueInDomain(setting.value, domain)
        ) ||
        (setting.key === "imageResolution" &&
          !manifest.settings.some((other) => other.key === "imageSize"))
      );
    })
  ) {
    return "Replace requires explicit size settings and an output format matching its source.";
  }
}
