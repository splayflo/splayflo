import { SYNC_STREAM_INLINE_MAX_BYTES, type SyncEvent } from "@splayflo/sync";

function serverSentEvent(name: string, data: Record<string, unknown>): string {
  return `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
}

/**
 * A sync event as the stream writes it (spec §4): `update` with the stored
 * update's bytes in base64; `changed` in its place for an update over
 * `SYNC_STREAM_INLINE_MAX_BYTES` (256 KiB), which the device fetches with an
 * exchange, so one large move never holds up every other event; `deleted` and
 * `removed` with the document id and seq.
 */
export function encodeSyncEvent(event: SyncEvent): string {
  const { docId, seq } = event;
  if (event.type !== "update") {
    return serverSentEvent(event.type, { docId, seq });
  }
  if (event.update.byteLength > SYNC_STREAM_INLINE_MAX_BYTES) {
    return serverSentEvent("changed", { docId, seq });
  }
  return serverSentEvent("update", {
    docId,
    seq,
    update: Buffer.from(
      event.update.buffer,
      event.update.byteOffset,
      event.update.byteLength
    ).toString("base64"),
  });
}
