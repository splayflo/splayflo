import { expect, test } from "bun:test";
import type { OutputContract } from "@splayflo/models";
import { SEGMENT_IMAGE_INVALID_RESULT } from "@splayflo/wire";
import { MAX_GENERATED_MEDIA_BYTES } from "@/domains/muse/constants";
import { createFalAudioPort } from "./createFalAudioPort";
import { createFalImagePort } from "./createFalImagePort";
import { createFalVideoPort } from "./createFalVideoPort";
import { decodeFalModelOutput } from "./decodeFalModelOutput";
import { readFalMaskCandidates } from "./readFalMaskCandidates";
import { readFalResult } from "./readFalResult";
import type { FalClientDeps } from "./types";

const QUEUE = "https://queue.fal.run/fal-ai/fixture/requests/result";
const FILE = "https://v3.fal.media/files/result";
const signal = new AbortController().signal;
const masks = {
  datatype: "image",
  decoder: { id: "mask-candidates", version: 1, field: "masks" },
} satisfies OutputContract;
const audio = {
  datatype: "audio",
  decoder: { id: "audio-url", version: 1, field: "audio" },
} satisfies OutputContract;

function host(response: () => Response) {
  const calls: {
    url: string;
    redirect?: RequestInit["redirect"];
    hasHeaders: boolean;
  }[] = [];
  const file = { url: FILE };
  const deps = {
    apiKey: () => "unused",
    fetchFn: async (input, init) => {
      const url = String(input);
      calls.push({
        url,
        redirect: init?.redirect,
        hasHeaders: !!init?.headers,
      });
      if (url === QUEUE) {
        return Response.json({
          image: file,
          masks: [file],
          video: file,
          audio: file,
        });
      }
      return response();
    },
  } satisfies FalClientDeps;
  return { deps, calls };
}

test("image, mask, audio and video ports reject an unapproved redirect without a second file request", async () => {
  const { deps, calls } = host(() =>
    Response.redirect("https://unlisted.example/file", 302)
  );
  const image = createFalImagePort(deps);
  for (const run of [
    () => image.result(QUEUE, signal),
    () => readFalMaskCandidates(deps, QUEUE, masks, signal),
    () => createFalAudioPort(deps).result(QUEUE, signal, audio),
    () => createFalVideoPort(deps).result(QUEUE, signal),
  ]) {
    expect(await run()).toMatchObject({ ok: false, code: "failed" });
    expect(calls.splice(0)).toEqual([
      { url: QUEUE, redirect: "error", hasHeaders: true },
      { url: FILE, redirect: "manual", hasHeaders: false },
    ]);
  }
  expect(
    await image.result(
      QUEUE,
      signal,
      masks,
      undefined,
      undefined,
      "segment-image"
    )
  ).toEqual({
    ok: false,
    code: "failed",
    error: SEGMENT_IMAGE_INVALID_RESULT,
  });
});

test("ordinary masks have a smaller budget than a single segmentation result", async () => {
  const { deps } = host(
    () =>
      new Response(Uint8Array.of(42), {
        headers: { "content-length": String(10 * 1024 * 1024 + 1) },
      })
  );
  expect(await readFalMaskCandidates(deps, QUEUE, masks, signal)).toMatchObject(
    {
      ok: false,
      code: "failed",
    }
  );
  const result = await readFalMaskCandidates(
    deps,
    QUEUE,
    masks,
    signal,
    "segment-image"
  );
  if (!result.ok) {
    throw new Error(result.error);
  }
  expect(result.items[0]?.bytes).toEqual(Uint8Array.of(42));
});

test("oversized files fail before the caller can read or save a stream", async () => {
  const { deps } = host(
    () =>
      new Response("short", {
        headers: { "content-length": String(MAX_GENERATED_MEDIA_BYTES + 1) },
      })
  );
  for (const run of [
    () => createFalImagePort(deps).result(QUEUE, signal),
    () => createFalAudioPort(deps).result(QUEUE, signal, audio),
    () => createFalVideoPort(deps).result(QUEUE, signal),
  ]) {
    expect(await run()).toMatchObject({ ok: false, code: "failed" });
  }
});

test("audio and video retain expiry, retry and recovery behavior", async () => {
  for (const kind of ["audio", "video"]) {
    const responses = [
      new Response("gone", { status: 410 }),
      new Response("busy", { status: 503 }),
      new Response("RIFF1234WAVE", {
        headers: { "content-type": "video/mp4" },
      }),
    ];
    const { deps } = host(() => responses.shift() ?? new Response(null));
    const run =
      kind === "audio"
        ? () => createFalAudioPort(deps).result(QUEUE, signal, audio)
        : () => createFalVideoPort(deps).result(QUEUE, signal);
    expect(await run()).toMatchObject({ ok: false, code: "missing" });
    expect(await run()).toMatchObject({ ok: false, code: "retryable" });
    const recovered = await run();
    if (!recovered.ok) {
      throw new Error(recovered.error);
    }
    expect(recovered.mediaType).toBe(
      kind === "audio" ? "audio/wav" : "video/mp4"
    );
    expect(await new Response(recovered.stream).text()).toBe("RIFF1234WAVE");
  }
});

test("the queue bounds inline results before parsing and retains error status", async () => {
  for (const [status, code] of [
    [200, "failed"],
    [422, "failed"],
    [503, "retryable"],
  ] satisfies [number, string][]) {
    const response = new Response("{}", {
      status,
      headers: { "content-length": String(2 * MAX_GENERATED_MEDIA_BYTES) },
    });
    const result = await readFalResult(
      { apiKey: () => "unused", fetchFn: async () => response },
      QUEUE,
      signal
    );
    expect(result).toMatchObject({ ok: false, code });
    expect(response.bodyUsed).toBe(true);
  }
});

test("model files keep their direct HTTPS path and never follow redirects", async () => {
  let redirect: RequestInit["redirect"] | undefined;
  const response = new Response("expired", { status: 404 });
  const result = await decodeFalModelOutput({
    output: { model: { url: FILE } },
    decoder: { id: "model-file", version: 1, paths: ["model"] },
    signal,
    fetchFn: async (_input, init) => {
      redirect = init?.redirect;
      return response;
    },
  });
  expect(redirect).toBe("error");
  expect(result).toMatchObject({ ok: false, code: "missing" });
  expect(response.bodyUsed).toBe(true);
});

test("an expired queue response releases its body without a media request", async () => {
  const response = new Response("expired", { status: 404 });
  let calls = 0;
  const result = await readFalResult(
    {
      apiKey: () => "unused",
      fetchFn: async () => {
        calls++;
        return response;
      },
    },
    QUEUE,
    signal
  );
  expect(result).toMatchObject({ ok: false, code: "missing" });
  expect(calls).toBe(1);
  expect(response.bodyUsed).toBe(true);
});
