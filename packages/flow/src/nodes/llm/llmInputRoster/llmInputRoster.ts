import type { LlmResolvedInput } from "@/nodes/llm/types";

export type LlmInputRosterRow = {
  edgeId: string;
  /** 1-based rank in connect order among live wires on the same handle. */
  index: number;
  /** The source's name; with `labelSuffix`, without the output's name. */
  label: string;
  /** The output's name, shown whole beside a name that may be shortened. */
  labelSuffix?: string;
  datatype: string;
};

/**
 * Resolved inputs → one row per wire. A collection wire expands to many
 * resolved items that share one `edgeId`; the roster names the wire, not the
 * items, so it collapses them.
 */
export function llmInputRoster(
  inputs: readonly LlmResolvedInput[]
): readonly LlmInputRosterRow[] {
  const rows: LlmInputRosterRow[] = [];
  const seen = new Set<string>();
  for (const input of inputs) {
    if (seen.has(input.edgeId)) {
      continue;
    }
    seen.add(input.edgeId);
    rows.push({
      edgeId: input.edgeId,
      index: input.inputIndex,
      ...rowLabel(input),
      datatype: input.datatype,
    });
  }
  return rows;
}

/** `sourceLabel` is `<name> · <output>` when an output name is set (`getSourceLabel`). */
function rowLabel(
  input: LlmResolvedInput
): Pick<LlmInputRosterRow, "label" | "labelSuffix"> {
  const output = input.sourceOutput;
  const suffix = ` · ${output}`;
  if (output === undefined || !input.sourceLabel.endsWith(suffix)) {
    return { label: input.sourceLabel };
  }
  return {
    label: input.sourceLabel.slice(0, -suffix.length),
    labelSuffix: output,
  };
}
