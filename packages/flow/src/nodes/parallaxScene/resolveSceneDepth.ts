import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import type { MergeWire } from "@/nodes/merge/types";
import { readImagePayload } from "./readImagePayload";
import type { SceneDepthInput, SceneSourceArgs } from "./types";

/** The depth map's one wire, with the image it serves; null when nothing is wired. */
export function resolveSceneDepth(
  args: SceneSourceArgs & { wire: MergeWire | null }
): SceneDepthInput | null {
  const { wire } = args;
  if (wire === null) {
    return null;
  }
  const source = args.sources.find((candidate) => candidate.id === wire.source);
  if (!source) {
    return null;
  }
  const handle = wire.sourceHandle ?? "";
  const datatype =
    args.resolveDatatype?.(source, handle) ??
    args.handleDatatypes[handle] ??
    "";
  const base = {
    edgeId: wire.edgeId,
    label: getSourceLabel(source),
    image: null,
    several: false,
  };
  if (wire.loops) {
    return { ...base, skipped: "loop" };
  }
  if (datatype !== "image") {
    return { ...base, skipped: "datatype" };
  }
  return {
    ...base,
    ...readImagePayload(
      args.resolveSourcePayload(
        source,
        wire.sourceHandle,
        args.runs,
        args.completions
      )
    ),
    skipped: null,
  };
}
