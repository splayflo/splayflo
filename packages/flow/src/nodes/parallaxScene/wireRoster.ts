import type { NodeRowFaninInput } from "@splayflo/uikit";
import type { SceneInput } from "./types";

/** One socket's rows on the card: the socket says what a wire is, so a row carries no role. */
export function wireRoster(inputs: readonly SceneInput[]): NodeRowFaninInput[] {
  return inputs.map((input) => ({
    edgeId: input.edgeId,
    index: input.index,
    label: input.label,
    datatype: input.datatype === "" ? "unknown" : input.datatype,
  }));
}
