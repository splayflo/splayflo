import { isRecord } from "@/utils/isRecord";
import { isGenerationDraft } from "./isGenerationDraft";
import type { GenerationMeta } from "./types";

export function isGenerationMeta(value: unknown): value is GenerationMeta {
  if (!isRecord(value)) {
    return false;
  }
  if (typeof value.mock !== "boolean") {
    return false;
  }
  return isGenerationDraft(value);
}
