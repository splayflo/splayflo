import type { StoredMediaType } from "@splayflo/wire";
import { sniffMediaMime } from "./sniffMediaMime";

/**
 * Reads up to `bytes` from the front of a stream, names its type from them
 * (`sniffMediaMime`), and answers a stream that yields the bytes read and then
 * the rest. The caller keeps or cancels the stream by the type.
 */
export async function sniffStreamPrefix(
  stream: ReadableStream<Uint8Array>,
  bytes: number
): Promise<{
  mediaType: StoredMediaType | undefined;
  stream: ReadableStream<Uint8Array>;
}> {
  const reader = stream.getReader();
  const held: Uint8Array[] = [];
  let length = 0;
  let ended = false;
  while (length < bytes && !ended) {
    const { done, value } = await reader.read();
    if (done) {
      ended = true;
    } else {
      held.push(value);
      length += value.byteLength;
    }
  }
  const prefix = new Uint8Array(length);
  let offset = 0;
  for (const chunk of held) {
    prefix.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const whole = new ReadableStream<Uint8Array>({
    start(controller) {
      if (length > 0) {
        controller.enqueue(prefix);
      }
      if (ended) {
        controller.close();
      }
    },
    async pull(controller) {
      if (ended) {
        return;
      }
      const { done, value } = await reader.read();
      if (done) {
        controller.close();
      } else {
        controller.enqueue(value);
      }
    },
    cancel: (reason) => reader.cancel(reason),
  });
  return {
    mediaType: sniffMediaMime(prefix.subarray(0, bytes)),
    stream: whole,
  };
}
