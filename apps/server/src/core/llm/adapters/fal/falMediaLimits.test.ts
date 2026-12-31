import { describe, expect, test } from "bun:test";
import { MAX_GENERATED_MEDIA_BYTES } from "@/domains/muse/constants";
import { readFalMedia } from "./readFalMedia";

const FILE = "https://v3.fal.media/files/image.png";
const signal = new AbortController().signal;

describe("fal image byte limits", () => {
  test("the default limit rejects an oversized declaration before buffering", async () => {
    const response = new Response("abc", {
      headers: { "content-length": String(MAX_GENERATED_MEDIA_BYTES + 1) },
    });
    const result = await readFalMedia(async () => response, FILE, signal);
    expect(result).toMatchObject({ ok: false, invalid: true });
    expect(response.bodyUsed).toBe(true);
  });

  test("counts every chunk even when the size is missing or understated", async () => {
    for (const declared of [undefined, "1"]) {
      let canceled = false;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(Uint8Array.of(1, 2));
          controller.enqueue(Uint8Array.of(3, 4));
        },
        cancel() {
          canceled = true;
        },
      });
      const result = await readFalMedia(
        async () =>
          new Response(body, {
            headers: declared ? { "content-length": declared } : {},
          }),
        FILE,
        signal,
        3
      );
      expect(result).toMatchObject({ ok: false, invalid: true });
      expect(canceled).toBe(true);
      expect(body.locked).toBe(false);
    }
  });

  test("accepts exactly the limit from a stream or inline image", async () => {
    const fetchFn = async () =>
      new Response(Uint8Array.of(1, 2), {
        headers: { "content-type": "image/png", "content-length": "2" },
      });
    for (const url of [FILE, "data:image/png;base64,AQI="]) {
      const result = await readFalMedia(fetchFn, url, signal, 2);
      expect(result).toEqual({
        ok: true,
        bytes: Uint8Array.of(1, 2),
        mediaType: "image/png",
      });
    }
  });

  test("refuses oversized or malformed inline images without fetching them", async () => {
    let calls = 0;
    for (const data of ["AQID", "AQIDBA==", "%%%", "data:image/png,abc"]) {
      const result = await readFalMedia(
        async () => {
          calls++;
          return new Response();
        },
        data.startsWith("data:") ? data : `data:image/png;base64,${data}`,
        signal,
        2
      );
      expect(result).toMatchObject({ ok: false, invalid: true });
    }
    expect(calls).toBe(0);
  });
});

test("fal media requests validate each redirect before the next GET", async () => {
  const calls: string[] = [];
  const result = await readFalMedia(
    async (input, init) => {
      calls.push(`${init?.redirect} ${input}`);
      return Response.redirect("https://unlisted.example/file.png", 302);
    },
    FILE,
    signal
  );
  expect(result).toMatchObject({ ok: false, invalid: true });
  expect(calls).toEqual([`manual ${FILE}`]);
});

test("the default stream limit applies even without a size header", async () => {
  const block = new Uint8Array(1024 * 1024);
  let length = 0;
  let canceled = false;
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (length > MAX_GENERATED_MEDIA_BYTES) {
          controller.error(new Error("reader should have canceled"));
          return;
        }
        length += block.byteLength;
        controller.enqueue(block);
      },
      cancel() {
        canceled = true;
      },
    },
    { highWaterMark: 0 }
  );
  const result = await readFalMedia(
    async () => new Response(body),
    FILE,
    signal
  );
  expect(length).toBeGreaterThan(MAX_GENERATED_MEDIA_BYTES);
  expect(result).toMatchObject({ ok: false, invalid: true });
  expect(canceled).toBe(true);
});

test("interrupted reads can be retried without disclosing the URL", async () => {
  const broken = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.error(new Error(FILE));
    },
  });
  for (const fetchFn of [
    async () => {
      throw new Error(FILE);
    },
    async () => new Response("busy", { status: 503 }),
    async () => new Response(broken),
  ]) {
    const result = await readFalMedia(fetchFn, FILE, signal);
    if (result.ok) {
      throw new Error("expected download to fail");
    }
    expect(result.invalid).toBeUndefined();
    expect(result.error).not.toContain(FILE);
  }
  expect(
    (await readFalMedia(async () => new Response("ok"), FILE, signal)).ok
  ).toBe(true);
});

test("invalid limits and canceled requests do not start a download", async () => {
  let calls = 0;
  const fetchFn = async () => {
    calls++;
    return new Response();
  };
  expect(
    await readFalMedia(fetchFn, FILE, signal, Number.POSITIVE_INFINITY)
  ).toMatchObject({
    ok: false,
    invalid: true,
  });
  expect((await readFalMedia(fetchFn, FILE, AbortSignal.abort())).ok).toBe(
    false
  );
  expect(calls).toBe(0);
});
