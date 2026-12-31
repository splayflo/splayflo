import {
  fingerprintText,
  getSourceLabel,
  isRecord,
  type TextImportCandidate,
} from "@splayflo/flow";
import { COMPOSE_DIRECTIONS_OUT_HANDLE } from "@/components/Flow/constants";
import { museResolveSourcePayload } from "./museResolveSourcePayload";

/** Snapshot-import the same live Directions that prompt and viewer wires read. */
export function museResolveComposeTextImport(sourceNode: {
  id: string;
  type?: string;
  data: unknown;
}): TextImportCandidate | null {
  if (!isRecord(sourceNode.data)) {
    return null;
  }
  const markdown = museResolveSourcePayload(
    { id: sourceNode.id, data: sourceNode.data },
    COMPOSE_DIRECTIONS_OUT_HANDLE,
    {},
    {}
  );
  if (typeof markdown !== "string" || markdown === "") {
    return null;
  }
  return {
    markdown,
    revisionKey: `${sourceNode.id}:${COMPOSE_DIRECTIONS_OUT_HANDLE}:${fingerprintText(markdown)}`,
    sourceLabel: getSourceLabel(sourceNode),
  };
}
