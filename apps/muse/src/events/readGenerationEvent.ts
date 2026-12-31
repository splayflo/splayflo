import type { GenerationEvent, GenerationTextEvent } from "@splayflo/wire";
import {
  hasGenerationFields,
  isGenerationCounter,
  isGenerationId,
  isTextRunId,
} from "@/components/Flow/generation/generationResourceReplies";
import type { ServerSentEvent } from "./readServerSentEvents";

export type GenerationDoorbell =
  | { type: "generation"; value: GenerationEvent }
  | { type: "generation-text"; value: GenerationTextEvent };

export function readGenerationEvent(
  event: ServerSentEvent
): GenerationDoorbell | "malformed" | null {
  if (event.event !== "generation" && event.event !== "generation-text") {
    return null;
  }
  let data: unknown;
  try {
    data = JSON.parse(event.data);
  } catch {
    return "malformed";
  }
  if (event.event === "generation") {
    return hasGenerationFields(data, ["batchId", "revision"]) &&
      isGenerationId(data.batchId) &&
      isGenerationCounter(data.revision) &&
      data.revision > 0
      ? {
          type: event.event,
          value: { batchId: data.batchId, revision: data.revision },
        }
      : "malformed";
  }
  if (
    !hasGenerationFields(data, [
      "batchId",
      "runId",
      "epoch",
      "sequence",
      "channel",
      "offset",
      "delta",
    ])
  ) {
    return "malformed";
  }
  const { batchId, runId, epoch, sequence, channel, offset, delta } = data;
  return isGenerationId(batchId) &&
    isTextRunId(runId) &&
    isGenerationId(epoch) &&
    isGenerationCounter(sequence) &&
    (channel === "text" || channel === "reasoning") &&
    isGenerationCounter(offset) &&
    typeof delta === "string" &&
    isGenerationCounter(offset + delta.length)
    ? {
        type: event.event,
        value: { batchId, runId, epoch, sequence, channel, offset, delta },
      }
    : "malformed";
}
