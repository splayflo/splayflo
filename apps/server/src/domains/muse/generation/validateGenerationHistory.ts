import type { GenerationHistoryValidator } from "@splayflo/sync";
import { isPortableGenerationDraft } from "@splayflo/wire";

/** The sync mutation already applies the structural version/media guards. */
export const validateGenerationHistory: GenerationHistoryValidator = (record) =>
  record.versions.every((version) => isPortableGenerationDraft(version.gen));
