import { LLM_DATA_HANDLE } from "@splayflo/wire";
import { isFlowChatHistoryRecord } from "./chatHistory/isFlowChatHistoryRecord";
import { orderChatMessages } from "./chatHistory/orderChatMessages";
import type * as Contract from "./headless.d";
import { isFlowLlmHistoryRecord } from "./llmHistory/isFlowLlmHistoryRecord";
import { collectPromptBlocks } from "./nodes/chat/collectPromptBlocks";
import { CHAT_PROMPT_OUTPUTS } from "./nodes/chat/readChatPromptOutput";
import { planSequenceChildren } from "./nodes/llm/sequence/prepareSequenceChildren";
import { readGeneratorSequence } from "./nodes/llm/sequence/readGeneratorSequence";
import { withPairFrames } from "./nodes/llm/sequence/withPairFrames";
import { makeSequencePairs } from "./nodes/pairNeighbors/makeSequencePairs";
import { readPairMode } from "./nodes/pairNeighbors/readPairMode";
import { PAIR_OUTPUT } from "./nodes/pairNeighbors/readSequencePairs";
import { CHAT_SEQUENCE_OUT, PAIR_OUT } from "./nodes/sequences/constants";

export const graphSequenceRows: typeof Contract.graphSequenceRows = (args) => {
  const mode = readPairMode(args.mode);
  const sourceHandle = args.kind === "chat" ? CHAT_SEQUENCE_OUT : PAIR_OUT;
  const blocks = isFlowChatHistoryRecord(args.history)
    ? collectPromptBlocks(orderChatMessages(args.history))
    : [];
  const outputs = new Map(
    blocks.flatMap((b) => {
      const r = b.revisions.at(-1);
      return r ? [[`chat-prompt:${b.id}`, r] as const] : [];
    })
  );
  const data =
    args.kind === "chat"
      ? { [CHAT_PROMPT_OUTPUTS]: outputs }
      : {
          mode,
          [PAIR_OUTPUT]: { mode, pairs: makeSequencePairs(args.images, mode) },
        };
  return (
    readGeneratorSequence(
      LLM_DATA_HANDLE,
      sourceHandle,
      args.node,
      [{ id: args.source, data }],
      [
        {
          source: args.source,
          sourceHandle,
          target: args.node,
          targetHandle: LLM_DATA_HANDLE,
        },
      ],
      args.overrides
    ) ?? { rows: [] }
  );
};
export const pairInventory: typeof Contract.pairInventory = withPairFrames;
export const graphSequenceChildren: typeof Contract.graphSequenceChildren = (
  rows,
  count,
  history,
  resolve,
  action
) => {
  if (history !== null && !isFlowLlmHistoryRecord(history)) {
    return { ok: false, error: "Unreadable sequence History" };
  }
  const plan = planSequenceChildren({
    history,
    action,
    sequence: {
      kind: rows[0]?.kind ?? "prompt",
      rows,
      pairs: rows.filter((r) => r.kind === "pair"),
    },
    runCount: count,
  });
  let step = plan.next();
  while (!step.done) {
    const input = resolve(step.value);
    if (typeof input === "string") {
      return { ok: false, error: input };
    }
    const { modelRef, outputModality, operationId } = input.manifest;
    step = plan.next({
      ok: true,
      child: {
        input,
        generateSeed: false,
        maxRequestBytes: 0,
        gen: {
          modelRef,
          modelName: modelRef,
          modality: outputModality,
          settings: {},
          operation: operationId,
        },
      },
    });
  }
  if (!step.value.ok) {
    return step.value;
  }
  return {
    ok: true,
    children: step.value.children.flatMap((c) =>
      c.gen.sequence ? [{ frozen: c.input, sequence: c.gen.sequence }] : []
    ),
  };
};
