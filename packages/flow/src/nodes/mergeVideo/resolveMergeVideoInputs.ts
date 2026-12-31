import { toMediaRef } from "@/assets/toMediaRef";
import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import type { MergeWire } from "@/nodes/merge/types";
import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowRunResult } from "@/stores/flowRuns";
import type {
  MergeVideoInput,
  MergeVideoNodeConfig,
  VideoMediaRef,
} from "./types";

export type ResolveMergeVideoInputsArgs = {
  wires: readonly MergeWire[];
  sources: readonly {
    id: string;
    /** The node's kind: names a source that has no name of its own. */
    type?: string;
    data: Record<string, unknown>;
  }[];
  runs: Record<string, FlowRunResult>;
  completions: Record<string, FlowLlmCompletion>;
  resolveSourcePayload: MergeVideoNodeConfig["resolveSourcePayload"];
  resolveDatatype?: MergeVideoNodeConfig["resolveDatatype"];
  handleDatatypes: Readonly<Record<string, string>>;
};

/** One row per live wire, in wire order, with the video its source serves. */
export function resolveMergeVideoInputs(
  args: ResolveMergeVideoInputsArgs
): readonly MergeVideoInput[] {
  const inputs: MergeVideoInput[] = [];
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
    const row = {
      edgeId: wire.edgeId,
      index: wire.index,
      label: getSourceLabel(source),
      datatype,
      video: null,
    };
    if (wire.loops) {
      inputs.push({ ...row, skipped: "loop" });
      continue;
    }
    if (datatype !== "video" && datatype !== "video-collection") {
      inputs.push({ ...row, skipped: "datatype" });
      continue;
    }
    const payload = args.resolveSourcePayload(
      source,
      wire.sourceHandle,
      args.runs,
      args.completions
    );
    if (datatype === "video-collection") {
      const clips: VideoMediaRef[] = [];
      let invalid = payload != null && !Array.isArray(payload);
      if (Array.isArray(payload)) {
        for (const value of payload) {
          const ref = toMediaRef(value);
          if (ref?.kind !== "video") {
            invalid = true;
            break;
          }
          clips.push(ref);
        }
      }
      inputs.push({
        ...row,
        label: invalid
          ? row.label
          : `${row.label} · ${clips.length} ${clips.length === 1 ? "clip" : "clips"}`,
        clips,
        skipped: invalid ? "datatype" : null,
      });
      continue;
    }
    const ref = toMediaRef(payload);
    inputs.push({
      ...row,
      video: ref?.kind === "video" ? ref : null,
      skipped: null,
    });
  }
  return inputs;
}
