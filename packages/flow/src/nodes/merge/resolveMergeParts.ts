import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import { payloadToString } from "@/nodes/llm/payloadToString/payloadToString";
import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowRunResult } from "@/stores/flowRuns";
import type { MergeNodeConfig, MergePart, MergeWire } from "./types";

export type ResolveMergePartsArgs = {
  wires: readonly MergeWire[];
  sources: readonly {
    id: string;
    /** The node's kind: names a source that has no name of its own. */
    type?: string;
    data: Record<string, unknown>;
  }[];
  runs: Record<string, FlowRunResult>;
  completions: Record<string, FlowLlmCompletion>;
  resolveSourcePayload: MergeNodeConfig["resolveSourcePayload"];
  resolveDatatype?: MergeNodeConfig["resolveDatatype"];
  handleDatatypes: Readonly<Record<string, string>>;
};

export function resolveMergeParts(
  args: ResolveMergePartsArgs
): readonly MergePart[] {
  const parts: MergePart[] = [];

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
    const part = {
      edgeId: wire.edgeId,
      index: wire.index,
      label: getSourceLabel(source),
      datatype,
      text: "",
    };

    if (wire.loops) {
      parts.push({ ...part, skipped: "loop" });
      continue;
    }

    if (datatype !== "markdown") {
      parts.push({ ...part, skipped: "datatype" });
      continue;
    }

    parts.push({
      ...part,
      text: payloadToString(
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

  return parts;
}
