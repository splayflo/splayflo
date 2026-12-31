import type { FlowClipboardPayload } from "@/clipboard/types";

let slot: FlowClipboardPayload | null = null;

export function setFlowClipboardMemory(payload: FlowClipboardPayload): void {
  slot = payload;
}

export function clearFlowClipboardMemory(): void {
  slot = null;
}

export function readFlowClipboardMemory(): FlowClipboardPayload | null {
  return slot;
}
