import { isPortableGenerationDraft } from "@splayflo/wire";
import type { GenerationDraft } from "./types";

export function isGenerationDraft(value: unknown): value is GenerationDraft {
  return isPortableGenerationDraft(value);
}
