import { expect, test } from "bun:test";
import { readBoundedResponse } from "./readBoundedResponse";

test("a missing body yields no bytes unless already canceled", async () => {
  const response = new Response(null);
  const bytes = await readBoundedResponse(
    response,
    0,
    new AbortController().signal
  );
  expect(bytes).toEqual(new Uint8Array());
  await expect(
    readBoundedResponse(response, 0, AbortSignal.abort())
  ).rejects.toThrow();
});

test("a shared budget can stop a response before the per-file limit", async () => {
  const charges: number[] = [];
  const bytes = await readBoundedResponse(
    new Response(Uint8Array.of(1, 2, 3)),
    8,
    new AbortController().signal,
    (size) => {
      charges.push(size);
      return false;
    }
  );
  expect(bytes).toBeUndefined();
  expect(charges).toEqual([3]);
});

test("abort releases a stalled stream without waiting for more data", async () => {
  const controller = new AbortController();
  let canceled = false;
  const stream = new ReadableStream<Uint8Array>({
    cancel() {
      canceled = true;
    },
  });
  const reading = readBoundedResponse(
    new Response(stream),
    1,
    controller.signal
  );
  controller.abort();
  await expect(reading).rejects.toThrow();
  expect(canceled).toBe(true);
  expect(stream.locked).toBe(false);
});
