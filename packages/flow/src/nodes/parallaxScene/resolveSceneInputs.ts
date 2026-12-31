import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import { readImagePayload } from "./readImagePayload";
import type { SceneInput, SceneSourceArgs, SceneWire } from "./types";

/** One row per live wire into a socket, in wire order, with the image its source serves. */
export function resolveSceneInputs(
  args: SceneSourceArgs & { wires: readonly SceneWire[] }
): SceneInput[] {
  const inputs: SceneInput[] = [];
  for (const wire of args.wires) {
    const source = args.sources.find(
      (candidate) => candidate.id === wire.source
    );
    if (!source) {
      continue;
    }
    const handle = wire.sourceHandle ?? "";
    const datatype =
      args.resolveDatatype?.(source, handle) ??
      args.handleDatatypes[handle] ??
      "";
    const base = {
      edgeId: wire.edgeId,
      index: wire.index,
      label: getSourceLabel(source),
      datatype,
      settings: wire.settings,
      image: null,
      several: false,
    };
    if (wire.loops) {
      inputs.push({ ...base, skipped: "loop" });
      continue;
    }
    if (datatype !== "image") {
      inputs.push({ ...base, skipped: "datatype" });
      continue;
    }
    inputs.push({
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
    });
  }
  return inputs;
}
