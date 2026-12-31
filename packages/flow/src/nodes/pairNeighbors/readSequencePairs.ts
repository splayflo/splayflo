import type { SequencePair } from "@/nodes/sequences/types";
import { isRecord } from "@/utils/isRecord";
import { readPairMode } from "./readPairMode";
import type { PairMode } from "./types";

// The endpoints are a projection of the live collection, like Chat's prompt
// sockets. A saved, pasted or reopened canvas recomputes them from its wires.
export const PAIR_OUTPUT = Symbol("pair-neighbors-output");
export type PairSourceData = Record<string, unknown> & {
  [PAIR_OUTPUT]?: { mode: PairMode; pairs: readonly SequencePair[] };
};
const EMPTY: readonly SequencePair[] = [];

export function readSequencePairs(data: unknown): readonly SequencePair[] {
  if (!isRecord(data)) {
    return EMPTY;
  }
  const source: PairSourceData = data;
  const output = source[PAIR_OUTPUT];
  return output?.mode === readPairMode(source.mode) ? output.pairs : EMPTY;
}
