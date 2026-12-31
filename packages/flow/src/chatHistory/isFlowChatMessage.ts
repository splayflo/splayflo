import { isPortableChatMessage } from "@splayflo/wire";
import type { FlowChatMessage } from "./types";
export function isFlowChatMessage(value: unknown): value is FlowChatMessage {
  return isPortableChatMessage(value);
}
