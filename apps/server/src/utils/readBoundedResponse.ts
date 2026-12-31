/** Reads through EOF within the byte bound and cancels stalled or oversized bodies. */
export async function readBoundedResponse(
  response: Response,
  maxBytes: number,
  signal: AbortSignal,
  chargeBytes?: (size: number) => boolean
): Promise<Uint8Array<ArrayBuffer> | undefined> {
  if (response.body === null) {
    signal.throwIfAborted();
    return new Uint8Array();
  }

  const reader = response.body.getReader();
  const cancel = () => {
    // The underlying transport may take time to finish canceling.
    reader.cancel().catch(() => undefined);
  };
  signal.addEventListener("abort", cancel, { once: true });

  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    signal.throwIfAborted();
    for (;;) {
      const next = await reader.read();
      signal.throwIfAborted();
      if (next.done) {
        break;
      }
      const remaining = maxBytes - length;
      const charged = chargeBytes?.(Math.min(remaining, next.value.byteLength));
      length += next.value.byteLength;
      if (charged === false || length > maxBytes) {
        cancel();
        return undefined;
      }
      chunks.push(next.value);
    }
  } catch (cause) {
    cancel();
    throw cause;
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }

  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}
