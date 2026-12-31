export type StreamEnd = {
  bytes: number;
  outcome: "completed" | "cancelled" | "failed";
};

/**
 * Passes a byte stream through unchanged and reports once how it ended and
 * how many bytes the reader took. Bun cancels a response body when the client
 * goes away, so `cancelled` is a download that stopped part way.
 *
 * `highWaterMark: 0` pulls only when the reader asks, so `bytes` counts what
 * was handed on, not what was read ahead.
 */
export function observeStreamEnd(
  source: ReadableStream<Uint8Array>,
  onEnd: (end: StreamEnd) => void
): ReadableStream<Uint8Array> {
  const reader = source.getReader();
  let bytes = 0;
  let ended = false;
  const finish = (outcome: StreamEnd["outcome"]) => {
    if (!ended) {
      ended = true;
      onEnd({ bytes, outcome });
    }
  };

  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        let next: Awaited<ReturnType<typeof reader.read>>;
        try {
          next = await reader.read();
        } catch (error) {
          finish("failed");
          controller.error(error);
          return;
        }
        if (ended) {
          // Cancelled while this read was pending.
          return;
        }
        if (next.done) {
          finish("completed");
          controller.close();
          return;
        }
        bytes += next.value.byteLength;
        controller.enqueue(next.value);
      },
      async cancel(reason) {
        finish("cancelled");
        await reader.cancel(reason);
      },
    },
    { highWaterMark: 0 }
  );
}
