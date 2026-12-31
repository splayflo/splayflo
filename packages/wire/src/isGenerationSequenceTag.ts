import type { GenerationKind, GenerationSequenceTag } from "./generationTypes";
import {
  isNonemptyString,
  isSafeGenerationIndex,
} from "./generationValidation";
import { isWireRecord } from "./isWireRecord";

export function isGenerationSequenceTag(
  value: unknown,
  modality: GenerationKind
): value is GenerationSequenceTag {
  return (
    isWireRecord(value, ["kind", "key", "label", "order", "take"]) &&
    ((modality === "image" && value.kind === "prompt") ||
      (modality === "video" && value.kind === "pair")) &&
    isNonemptyString(value.key) &&
    value.key.length <= 4096 &&
    isNonemptyString(value.label) &&
    value.label.length <= 4096 &&
    isSafeGenerationIndex(value.order) &&
    (value.take === undefined || isSafeGenerationIndex(value.take))
  );
}
