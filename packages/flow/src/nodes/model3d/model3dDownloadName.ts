import { MESHY_T25_MODEL } from "@splayflo/models/contracts/models/fal/meshyT25";
import type { FlowLlmHistoryVersion } from "@/llmHistory/types";
import { generatedMediaName } from "@/media/generatedMediaName";

/** The file name a download of this version's model gets, or null when it holds no model file. */
export function model3dDownloadName(
  version: Pick<
    FlowLlmHistoryVersion,
    "number" | "finishedAt" | "media" | "gen"
  >
): string | null {
  if (version.media === undefined) {
    return null;
  }
  if (version.gen.modelRef === MESHY_T25_MODEL) {
    return version.media.name;
  }
  return generatedMediaName({
    modelRef: version.gen.modelRef,
    operation: version.gen.operation,
    finishedAt: version.finishedAt,
    versionNumber: version.number,
    mock: version.gen.mock,
    mime: version.media.mime,
  });
}
