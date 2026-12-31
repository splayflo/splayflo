import {
  fingerprintText,
  getSourceLabel,
  isRecord,
  type TextImportCandidate,
} from "@splayflo/flow";
import { CAMERA_PATH_TEXT_OUT_HANDLE } from "@/components/Flow/constants";
import { museResolveSourcePayload } from "./museResolveSourcePayload";

/** Snapshot-import the same live directions that prompt and viewer wires read. */
export function museResolveCameraTextImport(sourceNode: {
  id: string;
  type?: string;
  data: unknown;
}): TextImportCandidate | null {
  if (!isRecord(sourceNode.data)) {
    return null;
  }
  const markdown = museResolveSourcePayload(
    { id: sourceNode.id, data: sourceNode.data },
    CAMERA_PATH_TEXT_OUT_HANDLE,
    {},
    {}
  );
  if (typeof markdown !== "string" || markdown === "") {
    return null;
  }
  return {
    markdown,
    revisionKey: `${sourceNode.id}:${CAMERA_PATH_TEXT_OUT_HANDLE}:${fingerprintText(markdown)}`,
    sourceLabel: getSourceLabel(sourceNode),
  };
}
