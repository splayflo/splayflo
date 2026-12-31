import { SYNC_HISTORY_MAX_VERSIONS } from "./constants";
import type {
  AppendGenerationVersionInput,
  AppendGenerationVersionOptions,
  GenerationHistoryMedia,
  GenerationHistoryMeta,
  GenerationHistoryRecord,
  GenerationHistoryVersion,
} from "./generationHistoryTypes";
import { generationMediaName } from "./generationMediaName";
import { hasMeaningfulGenerationOutput } from "./hasMeaningfulGenerationOutput";

/** Append to an already read and numbered history. Same-id protection only covers retained versions. */
export function appendGenerationVersion<
  Media extends GenerationHistoryMedia,
  Meta extends GenerationHistoryMeta,
>(
  record: GenerationHistoryRecord<Media, Meta>,
  input: AppendGenerationVersionInput<NoInfer<Media>, NoInfer<Meta>>,
  options: AppendGenerationVersionOptions = {}
): {
  record: GenerationHistoryRecord<Media, Meta>;
  version: GenerationHistoryVersion<Media, Meta> | null;
} {
  const existing = record.versions.find((version) => version.id === input.id);
  if (existing !== undefined) {
    return { record, version: existing };
  }
  if (!hasMeaningfulGenerationOutput(input)) {
    return { record, version: null };
  }
  const { updatedAt, modelId, media, ...fields } = input;
  const number = record.nextVersionNumber;
  const version: GenerationHistoryVersion<Media, Meta> = { ...fields, number };
  if (media !== undefined) {
    version.media = {
      ...media,
      name: generationMediaName({
        modelId,
        operation: input.gen.operation,
        mock: input.gen.mock,
        mime: media.mime,
        finishedAt: input.finishedAt,
        versionNumber: number,
        timeZone: options.timeZone,
      }),
    };
  }
  const versions = [version, ...record.versions].slice(
    0,
    SYNC_HISTORY_MAX_VERSIONS
  );
  const selection =
    options.select === false ? record.selectedVersionId : version.id;
  return {
    version,
    record: {
      ...record,
      versions,
      selectedVersionId:
        selection === null || versions.some((entry) => entry.id === selection)
          ? selection
          : version.id,
      nextVersionNumber: number + 1,
      updatedAt,
    },
  };
}
