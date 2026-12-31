import { SYNC_STREAM_INLINE_MAX_BYTES } from "@splayflo/sync";
import type { GenerationEvent, GenerationTextEvent } from "@splayflo/wire";

/** A stream that cannot carry a delta reconnects and reads the snapshot. */
export function encodeGenerationEvent(
  event: GenerationEvent | GenerationTextEvent
): string | null {
  const name = "channel" in event ? "generation-text" : "generation";
  const encoded = `event: ${name}\ndata: ${JSON.stringify(event)}\n\n`;
  return Buffer.byteLength(encoded) <= SYNC_STREAM_INLINE_MAX_BYTES
    ? encoded
    : null;
}
