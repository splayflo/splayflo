import type {
  GenerationHistoryMedia,
  GenerationHistoryRecord,
} from "./generationHistoryTypes";
import { hasMeaningfulGenerationOutput } from "./hasMeaningfulGenerationOutput";
import { withVersionSuffix } from "./withVersionSuffix";

/** Legacy repair at adoption or local owner hydration. A live shared history keeps its numbering. */
export function compactLegacyGenerationHistory<
  Media extends GenerationHistoryMedia,
  Meta,
>(
  record: GenerationHistoryRecord<Media, Meta>,
  updatedAt: number
): GenerationHistoryRecord<Media, Meta> {
  const meaningful = record.versions.filter(hasMeaningfulGenerationOutput);
  if (meaningful.length === record.versions.length) {
    return record;
  }
  const versions = meaningful.map((version, index) => {
    const number = meaningful.length - index;
    if (version.number === number) {
      return version;
    }
    const { media } = version;
    return {
      ...version,
      number,
      ...(media === undefined
        ? {}
        : { media: { ...media, name: withVersionSuffix(media.name, number) } }),
    };
  });
  return {
    ...record,
    versions,
    selectedVersionId: versions.some(
      ({ id }) => id === record.selectedVersionId
    )
      ? record.selectedVersionId
      : (versions[0]?.id ?? null),
    nextVersionNumber: versions.length + 1,
    updatedAt,
  };
}
