/** Decode a byte stream to text without TextDecoderStream (whose lib typings
 *  clash with `pipeThrough` under Bun's stricter typed-array generics). */
export function decodeStream(
  body: ReadableStream<Uint8Array>
): ReadableStream<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  return new ReadableStream<string>({
    async pull(controller) {
      const { value, done } = await reader.read();
      if (done) {
        controller.close();
        return;
      }
      controller.enqueue(decoder.decode(value, { stream: true }));
    },
    cancel() {
      reader.cancel();
    },
  });
}
