import { type OperationContract, parseModelRef } from "@splayflo/models";
import type { SubmissionManifest } from "@splayflo/wire";
import { composeManifestPrompt } from "./composeManifestPrompt";
import type { CheckedImage, EncodedOperation } from "./types";
export function encodeOpenRouterImageOperation(
  contract: OperationContract,
  manifest: SubmissionManifest,
  files: ReadonlyMap<number, CheckedImage>
): EncodedOperation {
  const ref = parseModelRef(contract.modelRef);
  if (
    ref?.host !== "openrouter" ||
    contract.binding.codec !== "openrouter-image-json"
  ) {
    throw new Error("Wrong OpenRouter image binding");
  }
  const body: Record<string, unknown> = {
    model: ref.modelId,
    prompt: composeManifestPrompt(manifest),
    n: 1,
  };
  const references: { type: "image_url"; image_url: { url: string } }[] = [];
  for (const input of manifest.inputs) {
    if (input.kind === "text") {
      continue;
    }
    if (input.kind !== "image" || input.role !== "references") {
      throw new Error("Unsupported OpenRouter role");
    }
    const file = files.get(input.fileIndex);
    if (!file) {
      throw new Error("Missing Reference image");
    }
    references.push({ type: "image_url", image_url: { url: file.dataUrl } });
  }
  if (references.length) {
    body.input_references = references;
  }
  for (const setting of manifest.settings) {
    const field = contract.binding.settingFields[setting.key];
    if (!field) {
      throw new Error("Unsupported setting");
    }
    body[field] = setting.value;
  }
  if (contract.routePolicy.kind === "pinned") {
    body.provider = {
      only: [contract.routePolicy.provider],
      allow_fallbacks: false,
    };
  } else if (contract.routePolicy.kind === "reviewed-set") {
    body.provider = {
      only: [...contract.routePolicy.providers],
      order: [...contract.routePolicy.fallbackOrder],
      allow_fallbacks: true,
    };
  } else if (contract.routePolicy.kind !== "host-managed-core") {
    throw new Error("Unsupported serving route");
  }
  return { kind: "openrouter-image-json", body };
}
