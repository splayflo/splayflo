import type { KieImageBinding, Scalar } from "@splayflo/models";
import type { SubmissionManifest } from "@splayflo/wire";
import { composeManifestPrompt } from "./composeManifestPrompt";
import type { CheckedImage, EncodedKieImageOperation } from "./types";

export function encodeKieImageOperation(
  binding: KieImageBinding,
  manifest: SubmissionManifest,
  files: ReadonlyMap<number, CheckedImage>
): EncodedKieImageOperation {
  const input: Record<string, Scalar> = {
    [binding.roleFields.prompt]: composeManifestPrompt(manifest),
  };
  for (const setting of manifest.settings) {
    const field = binding.settingFields[setting.key];
    if (!(field && Object.hasOwn(binding.settingFields, setting.key))) {
      throw new Error("Unsupported Kie image setting");
    }
    input[field] =
      setting.key === "outputFormat" && setting.value === "jpeg"
        ? binding.jpegValue
        : setting.value;
  }
  const referenceField = binding.roleFields.references;
  const references: CheckedImage[] = [];
  for (const use of manifest.inputs) {
    if (use.kind === "text") {
      continue;
    }
    if (!referenceField || use.kind !== "image" || use.role !== "references") {
      throw new Error("Unsupported Kie image role");
    }
    const file = files.get(use.fileIndex);
    if (!file) {
      throw new Error("Missing Reference image");
    }
    references.push(file);
  }
  const encoded = {
    kind: "kie-image-json",
    endpointId: binding.endpointId,
    input,
  } satisfies EncodedKieImageOperation;
  return referenceField ? { ...encoded, referenceField, references } : encoded;
}
