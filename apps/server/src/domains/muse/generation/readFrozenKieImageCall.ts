import { KIE_MINIMAX_H3_IMAGE_CONTRACT } from "@splayflo/models/contracts/models/kie/minimaxH3Image";
import { KIE_NANO_BANANA_21_CONTRACT } from "@splayflo/models/contracts/models/kie/nanoBanana21";
import type { SubmissionManifest } from "@splayflo/wire";
import { composeManifestPrompt } from "@/core/llm/contracts/composeManifestPrompt";
import type {
  CheckedImage,
  EncodedKieImageOperation,
} from "@/core/llm/contracts/types";
import { isRecord } from "@/types/typeguards/isRecord";

/** Version 1 stores the frozen call with data URLs replaced by image slots.
 * Reuse the checked files and verify each filled slot against its admitted use. */
export function readFrozenKieImageCall(
  value: unknown,
  manifest: SubmissionManifest,
  files: ReadonlyMap<number, CheckedImage>
): EncodedKieImageOperation | null {
  if (
    !isRecord(value) ||
    value.kind !== "kie-image-json" ||
    !isRecord(value.input) ||
    value.input.prompt !== composeManifestPrompt(manifest)
  ) {
    return null;
  }
  const model =
    manifest.modelRef === KIE_NANO_BANANA_21_CONTRACT.modelRef
      ? KIE_NANO_BANANA_21_CONTRACT
      : KIE_MINIMAX_H3_IMAGE_CONTRACT;
  const binding = model.operations.find(
    ({ operationId }) => operationId === manifest.operationId
  )?.binding;
  if (
    model.modelRef !== manifest.modelRef ||
    binding?.codec !== "kie-image-json" ||
    binding.version !== 1 ||
    value.endpointId !== binding.endpointId ||
    Object.keys(value.input).length !== manifest.settings.length + 1
  ) {
    return null;
  }
  const fields: [string, string | number | boolean][] = [
    ["prompt", value.input.prompt],
  ];
  // Require each persisted scalar to match the admitted manifest and the v1
  // field mapping before it can be used for dispatch.
  for (const { key, value: setting } of manifest.settings) {
    const field = binding.settingFields[key];
    if (!(field && Object.hasOwn(binding.settingFields, key))) {
      return null;
    }
    const expected =
      key === "outputFormat" && setting === "jpeg"
        ? binding.jpegValue
        : setting;
    if (value.input[field] !== expected) {
      return null;
    }
    fields.push([field, expected]);
  }
  const operation = {
    kind: value.kind,
    endpointId: binding.endpointId,
    input: Object.fromEntries(fields),
  } satisfies EncodedKieImageOperation;
  const uses = manifest.inputs.filter(({ kind }) => kind !== "text");
  const referenceField = binding.roleFields.references;
  if (referenceField === undefined) {
    return uses.length === 0 &&
      value.referenceField === undefined &&
      value.references === undefined
      ? operation
      : null;
  }
  if (
    value.referenceField !== referenceField ||
    !Array.isArray(value.references) ||
    uses.length === 0 ||
    value.references.length !== uses.length
  ) {
    return null;
  }
  const references: CheckedImage[] = [];
  for (const [index, use] of uses.entries()) {
    const file =
      use.kind === "image" && use.role === "references"
        ? files.get(use.fileIndex)
        : undefined;
    const saved: unknown = value.references[index];
    if (
      !(file && isRecord(saved)) ||
      saved.sha256 !== file.sha256 ||
      saved.dataUrl !== file.dataUrl
    ) {
      return null;
    }
    references.push(file);
  }
  return { ...operation, referenceField, references };
}
