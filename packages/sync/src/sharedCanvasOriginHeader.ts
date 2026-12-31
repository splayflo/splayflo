import { parseSyncMessage } from "./parseSyncMessage";
import type { SharedCanvasWriteOrigin } from "./sharedCanvasTypes";
import type { ExchangeMessage } from "./types";

export const SHARED_CANVAS_ORIGIN_HEADER = "X-Splayflo-Canvas-Writer";

/** Positional flags accompany the unchanged binary exchange framing. */
export function encodeSharedCanvasOrigins(
  messages: readonly ExchangeMessage[]
): string | undefined {
  const marks = messages.map(({ sharedOrigin }) => {
    if (sharedOrigin === "new_canvas") {
      return "c";
    }
    if (sharedOrigin === "new_adoption") {
      return "a";
    }
    return sharedOrigin === "native" ? "n" : "-";
  });
  return marks.every((mark) => mark === "-") ? undefined : marks.join("");
}

export function readSharedCanvasOrigins(
  messages: ExchangeMessage[],
  header: string | null
): boolean {
  if (header === null) {
    return true;
  }
  if (header.length !== messages.length || !/^[can-]*$/u.test(header)) {
    return false;
  }
  for (const [index, message] of messages.entries()) {
    const mark = header[index];
    if (mark === "-") {
      continue;
    }
    if (parseSyncMessage(message.message).type !== "update") {
      return false;
    }
    const origin: SharedCanvasWriteOrigin =
      mark === "c" ? "new_canvas" : mark === "a" ? "new_adoption" : "native";
    message.sharedOrigin = origin;
  }
  return true;
}
