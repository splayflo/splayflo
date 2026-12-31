import type { ModelSummary } from "@splayflo/models";
import { MOCK_MODE_CHANGED } from "@/nodes/llm/constants";
import { createStreamPartDecoder } from "@/nodes/llm/decodeStreamParts";
import { findMuseAction } from "@/nodes/llm/findMuseAction";
import type { LlmStreamInput, LlmStreamResult } from "@/nodes/llm/types";
import type { FlowStorage } from "@/storage/types";
import { checkReplaceImageLimits } from "./checkReplaceImageLimits";
import {
  REPLACE_FIND_PROMPT,
  REPLACE_STREAM_ERROR,
  REPLACE_STREAM_TEXT,
} from "./constants";
import { readFoundRegions } from "./readFoundRegions";
import { readReplacementSource } from "./readReplacementSource";
import type { ReplaceImage } from "./types";

export async function findReplaceObjects(args: {
  source: ReplaceImage;
  media: FlowStorage["media"];
  models: readonly ModelSummary[];
  stream: (
    input: LlmStreamInput,
    signal: AbortSignal
  ) => Promise<LlmStreamResult>;
  signal: AbortSignal;
  mock: boolean;
  currentMock?: () => boolean;
}) {
  const choice = findMuseAction(args.models, "findObjects");
  if (!choice?.available) {
    throw new Error(
      "The object-finding model is not available in the catalog."
    );
  }
  const { operation } = choice;
  args.signal.throwIfAborted();
  const { blob, source } = await readReplacementSource(args.source, args.media);
  args.signal.throwIfAborted();
  if (args.currentMock && args.currentMock() !== args.mock) {
    throw new Error(MOCK_MODE_CHANGED);
  }
  checkReplaceImageLimits(operation, [source], REPLACE_FIND_PROMPT, []);
  const result = await args.stream(
    {
      version: 2,
      manifest: {
        version: 2,
        action: "findObjects",
        modelRef: operation.modelRef,
        operationId: operation.operationId,
        outputModality: "text",
        contract: { ...operation.contract },
        mock: args.mock,
        inputs: [
          {
            kind: "text",
            inputKey: "authored:user",
            role: "prompt",
            origin: "user",
            text: REPLACE_FIND_PROMPT,
          },
          {
            kind: "image",
            inputKey: "source",
            role: "messageImages",
            fileIndex: 0,
          },
        ],
        settings: [],
      },
      files: [blob],
    },
    args.signal
  );
  if (!result.ok) {
    throw new Error(result.error);
  }
  const decoder = createStreamPartDecoder();
  let text = "";
  for await (const chunk of result.stream) {
    args.signal.throwIfAborted();
    for (const part of decoder.push(chunk)) {
      if (part.type === REPLACE_STREAM_ERROR) {
        throw new Error(part.message);
      }
      if (part.type === REPLACE_STREAM_TEXT) {
        text += part.text;
      }
    }
  }
  for (const part of decoder.finish()) {
    if (part.type === REPLACE_STREAM_ERROR) {
      throw new Error(part.message);
    }
    if (part.type === REPLACE_STREAM_TEXT) {
      text += part.text;
    }
  }
  args.signal.throwIfAborted();
  return readFoundRegions(text);
}
