import type {
  OperationSummary,
  RoutingOperation,
} from "@splayflo/models/contracts/types";
import { settingValueInDomain } from "@splayflo/models/contracts/validation/settingValueInDomain";

export type MuseAction = keyof NonNullable<OperationSummary["museActions"]>;
export const NAME_OUTPUT_TOKENS = 24;
export const NAME_IMAGE_EFFORT = "none";

/**
 * Structural compatibility only. The server checks approval, budget review,
 * operator choice and access. Actual files and settings still go through admission.
 */
export function supportsMuseAction(
  operation: RoutingOperation,
  action: MuseAction
): boolean {
  const { output, strategy, settings, textPolicy, inputs, constraints } =
    operation;
  const replace = action === "replace";
  const textOnly = action === "nameText";
  const policy = operation.selectionPolicy.outputs.find(
    (row) => row.modality === output.datatype
  );
  const selected = textOnly
    ? policy?.defaultOperationId
    : ((replace ? policy?.referenceOperationId : undefined) ??
      policy?.imageOperationId ??
      policy?.defaultOperationId);
  if (
    selected !== operation.operationId ||
    strategy.version !== 1 ||
    output.decoder.version !== 1
  ) {
    return false;
  }
  if (replace) {
    if (
      !(
        strategy.id === "reference-images" &&
        textPolicy.kind === "prompt" &&
        // Replace exposes size presets and an optional tier tied to a preset.
        !settings.resolution &&
        (!settings.imageResolution || settings.imageSize) &&
        [settings.imageSize, settings.imageResolution].every(
          (domain) =>
            !domain ||
            (domain.type === "string" &&
              domain.allowedOrigins.includes("explicit") &&
              domain.values?.length &&
              domain.values.every(
                (value) =>
                  typeof value === "string" &&
                  settingValueInDomain(value, domain)
              ))
        ) &&
        output.datatype === "image" &&
        !output.semantic &&
        (output.decoder.id === "single-image-url" ||
          output.decoder.id === "kie-image-url")
      )
    ) {
      return false;
    }
  } else if (
    !(
      strategy.id === "message-content" &&
      textPolicy.kind === "messages" &&
      output.datatype === "text" &&
      output.decoder.id === "sdk-text"
    )
  ) {
    return false;
  }
  if (action === "nameImage" || textOnly) {
    const tokens = settings.maxOutputTokens;
    const effort = settings.effort;
    if (
      !(
        textPolicy.kind === "messages" &&
        textPolicy.context === "system-message" &&
        tokens?.allowedOrigins.includes("explicit") &&
        settingValueInDomain(NAME_OUTPUT_TOKENS, tokens)
      )
    ) {
      return false;
    }
    if (textOnly) {
      return !inputs.messageImages?.minCount;
    }
    if (
      !(
        effort?.allowedOrigins.includes("explicit") &&
        effort.values?.includes(NAME_IMAGE_EFFORT) &&
        settingValueInDomain(NAME_IMAGE_EFFORT, effort)
      )
    ) {
      return false;
    }
  }
  const role = replace ? "references" : "messageImages";
  const input = inputs[role];
  const limits = constraints[role];
  if (
    !input ||
    input.shape !== "ordered-array" ||
    input.minCount > 1 ||
    (input.maxCount.kind === "known" && input.maxCount.value < 1) ||
    (input.hostMaxCount?.kind === "known" && input.hostMaxCount.value < 1) ||
    !limits ||
    limits.application.mimeTypes?.kind !== "known"
  ) {
    return false;
  }
  const scopes = [limits.application, limits.host, limits.provider];
  // The editor can preflight MIME, bytes and dimensions, but has no alpha facts.
  if (scopes.some((scope) => scope?.alpha === "forbidden")) {
    return false;
  }
  const domain = settings.outputFormat;
  return ["png", "jpeg", "webp"].some(
    (format) =>
      scopes.every(
        (scope) =>
          scope?.mimeTypes?.kind !== "known" ||
          scope.mimeTypes.value.includes(`image/${format}`)
      ) &&
      (!replace ||
        (domain?.allowedOrigins.includes("explicit") &&
          domain.values?.includes(format) &&
          settingValueInDomain(format, domain)))
  );
}
