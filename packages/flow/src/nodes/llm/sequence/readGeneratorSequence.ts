import { readChatPromptSequence } from "@/nodes/chat/readChatPromptSequence";
import { readInputIntent } from "@/nodes/llm/inputRouting/readInputIntent";
import { readSequencePairs } from "@/nodes/pairNeighbors/readSequencePairs";
import { CHAT_SEQUENCE_OUT, type PAIR_OUT } from "@/nodes/sequences/constants";
import type { SequencePair, SequencePrompt } from "@/nodes/sequences/types";
import { isRecord } from "@/utils/isRecord";

export type GeneratorSequenceRow =
  | ({ kind: "prompt" } & SequencePrompt)
  | ({ kind: "pair"; prompt?: string } & SequencePair);
export type GeneratorSequence = {
  kind: "prompt" | "pair";
  rows: readonly GeneratorSequenceRow[];
  pairs: readonly SequencePair[];
  error?: string;
};

export function hasUserPromptOverride(userPrompt: unknown, userWired: boolean) {
  return (
    userWired || (typeof userPrompt === "string" && userPrompt.trim() !== "")
  );
}

/** A connected, empty source is distinct from a generator with no sequence wire. */
export function readGeneratorSequence(
  inputHandle: string,
  sourceHandle: typeof CHAT_SEQUENCE_OUT | typeof PAIR_OUT | undefined,
  nodeId: string,
  nodes: readonly { id: string; data: Record<string, unknown> }[],
  edges: readonly {
    source: string;
    sourceHandle?: string | null;
    target: string;
    targetHandle?: string | null;
    data?: unknown;
  }[],
  overrides: unknown
): GeneratorSequence | undefined {
  if (!sourceHandle) {
    return undefined;
  }
  const wires = edges.filter(
    (edge) =>
      edge.target === nodeId &&
      edge.targetHandle === inputHandle &&
      edge.sourceHandle === sourceHandle &&
      readInputIntent(edge.data).kind !== "excluded"
  );
  if (!wires.length) {
    return undefined;
  }
  const kind = sourceHandle === CHAT_SEQUENCE_OUT ? "prompt" : "pair";
  const empty = { kind, rows: [], pairs: [] } satisfies GeneratorSequence;
  const [wire] = wires;
  if (wires.length !== 1 || !wire) {
    return {
      ...empty,
      error:
        kind === "prompt"
          ? "Connect one prompt sequence at a time."
          : "Connect one Pair neighbors output.",
    };
  }
  const source = nodes.find((node) => node.id === wire.source);
  if (source && kind === "prompt") {
    const prompts = readChatPromptSequence(source.data);
    if (prompts.length) {
      return {
        kind,
        pairs: [],
        rows: prompts.map((row) => ({
          ...row,
          kind,
          key: JSON.stringify([source.id, row.key]),
        })),
      };
    }
  }
  if (source && kind === "pair") {
    const pairs = readSequencePairs(source.data);
    if (pairs.length) {
      return {
        kind,
        pairs,
        rows: pairs.map((row) => {
          const override = isRecord(overrides) ? overrides[row.key] : undefined;
          return {
            ...row,
            kind: "pair",
            prompt:
              typeof override === "string" && override.trim()
                ? override
                : undefined,
          };
        }),
      };
    }
  }
  return {
    ...empty,
    error:
      kind === "prompt"
        ? "Add prompts to the connected Chat."
        : "Choose images in the collection feeding Pair neighbors.",
  };
}
