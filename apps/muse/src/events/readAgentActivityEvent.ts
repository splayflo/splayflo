import { isRecord } from "@splayflo/flow";
import { isCanvasId } from "@splayflo/sync";
import { type AgentActivityEvent, isGenerationUuid } from "@splayflo/wire";
import type { ServerSentEvent } from "./readServerSentEvents";

/** Activity notifications name an owner resource and do not advance sync. */
export function readAgentActivityEvent(
  event: ServerSentEvent
): AgentActivityEvent | "malformed" | null {
  if (event.event !== "agent_activity") {
    return null;
  }
  try {
    const data: unknown = JSON.parse(event.data);
    if (isRecord(data)) {
      const { action, canvasId, changeId, storeId } = data;
      if (
        (action === "edit" || action === "undo") &&
        typeof canvasId === "string" &&
        isCanvasId(canvasId) &&
        isGenerationUuid(changeId) &&
        typeof storeId === "string" &&
        storeId.length > 0
      ) {
        return { action, canvasId, changeId, storeId };
      }
    }
  } catch {
    return "malformed";
  }
  return "malformed";
}
