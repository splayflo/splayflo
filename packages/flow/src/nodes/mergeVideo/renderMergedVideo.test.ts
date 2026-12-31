import { describe, expect, test } from "bun:test";
import { mergedVideoName } from "@/media/mergedVideoName";
import type { FlowStorage, MediaPutOptions } from "@/storage/types";
import { renderMergedVideo } from "./renderMergedVideo";
import type {
  EditSequenceAudio,
  JoinVideosFn,
  JoinVideosResult,
  VideoMediaRef,
} from "./types";

const video = (assetId: string): VideoMediaRef => ({
  kind: "video",
  assetId,
  mime: "video/mp4",
  size: 4,
  name: `${assetId}.mp4`,
  width: 768,
  height: 1344,
  durationMs: 5000,
});

function memoryMedia(seed: Record<string, Blob>) {
  const blobs = new Map(Object.entries(seed));
  const puts: Blob[] = [];
  const putOptions: (MediaPutOptions | undefined)[] = [];
  return {
    puts,
    putOptions,
    media: {
      get: async (hash: string) => blobs.get(hash),
      put: async (blob: Blob, options?: MediaPutOptions) => {
        puts.push(blob);
        putOptions.push(options);
        const hash = `joined-${puts.length}`;
        blobs.set(hash, blob);
        return hash;
      },
      collectGarbage: async () => ({ ran: false, reason: "not-due" }),
      sendQueued: async () => ({ ran: false, reason: "no-remote" }),
    } satisfies FlowStorage["media"],
  };
}

const joinedBlob = new Blob(["joined-bytes"], { type: "video/mp4" });
const okJoin: JoinVideosResult = {
  ok: true,
  blob: joinedBlob,
  width: 768,
  height: 1344,
  durationMs: 15_375,
};
const FINISHED_AT = new Date(2026, 9, 6, 21, 5, 9).getTime();

test("freezes video, clip, and audio settings before asynchronous media reads", async () => {
  const audio: EditSequenceAudio = {
    version: 1,
    soundtrack: null,
    effects: [
      {
        id: "cue",
        media: {
          kind: "audio",
          assetId: "sound",
          mime: "audio/wav",
          size: 1,
          name: "Sound.wav",
          durationMs: 1000,
        },
        startSeconds: 0.5,
        sourceStartSeconds: 0,
        durationSeconds: 1,
        fadeInSeconds: 0.1,
        fadeOutSeconds: 0.2,
      },
    ],
  };
  const edits = [
    { head: 1, tail: 2, points: [{ frame: 2, speed: 2, easing: "linear" }] },
  ] satisfies import("./types").ClipEdit[];
  const inputs = [video("a"), video("b")];
  const arrangement = {
    layout: {
      version: 1,
      wires: ["wire"],
      tracks: [{ muted: true, hidden: false, clips: [] }],
    },
    edgeIds: ["wire"],
  } satisfies import("./types").RenderArrangement;
  const expected = structuredClone({ inputs, edits, audio, arrangement });
  const { media } = memoryMedia({
    a: new Blob(["a"]),
    b: new Blob(["b"]),
    sound: new Blob(["sound"]),
  });
  const { calls, joinVideos } = recordingJoin(okJoin);
  const rendering = renderMergedVideo({
    inputs,
    edits,
    audio,
    arrangement,
    seamless: true,
    loop: false,
    joinVideos,
    media,
    signal: new AbortController().signal,
    now: () => FINISHED_AT,
  });
  inputs[1].assetId = "replacement";
  arrangement.edgeIds[0] = "changed";
  arrangement.layout.wires[0] = "changed";
  edits[0].head = 99;
  edits[0].points[0].speed = 8;
  if (audio.effects[0]) {
    audio.effects[0].fadeOutSeconds = 0.5;
  }
  expect((await rendering).kind).toBe("done");
  expect(calls[0]?.edits).toEqual(expected.edits);
  expect(calls[0]?.arrangement).toEqual(expected.arrangement);
  expect(calls[0]?.audio?.settings).toEqual(expected.audio);
  expect(await calls[0]?.audio?.getBlob("sound")).toBe(
    await media.get("sound")
  );
});

function recordingJoin(
  result:
    | JoinVideosResult
    | ((args: Parameters<JoinVideosFn>[0]) => Promise<JoinVideosResult>)
) {
  const calls: Parameters<JoinVideosFn>[0][] = [];
  const joinVideos: JoinVideosFn = (args) => {
    calls.push(args);
    return typeof result === "function"
      ? result(args)
      : Promise.resolve(result);
  };
  return { calls, joinVideos };
}

describe("renderMergedVideo", () => {
  test("stores the render on this device only: it is never queued for upload", async () => {
    const { media, putOptions } = memoryMedia({ a: new Blob(["a"]) });
    const outcome = await renderMergedVideo({
      inputs: [video("a")],
      seamless: true,
      loop: false,
      joinVideos: recordingJoin(okJoin).joinVideos,
      media,
      signal: new AbortController().signal,
      now: () => FINISHED_AT,
    });

    expect(outcome.kind).toBe("done");
    expect(putOptions).toEqual([{ deviceOnly: true }]);
  });

  test("joins the stored inputs in order and stores the result", async () => {
    const a = new Blob(["a"]);
    const b = new Blob(["b"]);
    const { media, puts } = memoryMedia({ a, b });
    const { calls, joinVideos } = recordingJoin(okJoin);
    const outcome = await renderMergedVideo({
      inputs: [video("b"), video("a")],
      seamless: true,
      loop: false,
      joinVideos,
      media,
      signal: new AbortController().signal,
      now: () => FINISHED_AT,
    });
    // Identity, not toEqual: two Blobs compare equal whatever they hold.
    expect(calls).toHaveLength(1);
    expect(calls[0]?.inputs).toHaveLength(2);
    expect(calls[0]?.inputs[0]).toBe(b);
    expect(calls[0]?.inputs[1]).toBe(a);
    expect(calls[0]?.seamless).toBe(true);
    expect(calls[0]?.loop).toBe(false);
    expect(puts).toHaveLength(1);
    expect(puts[0]).toBe(joinedBlob);
    expect(outcome).toEqual({
      kind: "done",
      media: {
        kind: "video",
        assetId: "joined-1",
        mime: "video/mp4",
        size: joinedBlob.size,
        name: mergedVideoName(FINISHED_AT),
        width: okJoin.width,
        height: okJoin.height,
        durationMs: okJoin.durationMs,
      },
    });
  });

  test("an input whose blob is gone fails, naming it, before any join", async () => {
    const { media, puts } = memoryMedia({ a: new Blob(["a"]) });
    const { calls, joinVideos } = recordingJoin(okJoin);
    const outcome = await renderMergedVideo({
      inputs: [video("a"), video("missing")],
      seamless: true,
      loop: true,
      joinVideos,
      media,
      signal: new AbortController().signal,
      now: () => FINISHED_AT,
    });
    expect(outcome).toEqual({
      kind: "failed",
      error: "Input 2 is no longer stored",
    });
    expect(calls).toHaveLength(0);
    expect(puts).toHaveLength(0);
  });

  test("a refused join passes its reason on and stores nothing", async () => {
    const { media, puts } = memoryMedia({ a: new Blob(["a"]) });
    const { joinVideos } = recordingJoin({
      ok: false,
      error: "This browser cannot encode H.264 video",
    });
    const outcome = await renderMergedVideo({
      inputs: [video("a")],
      seamless: true,
      loop: true,
      joinVideos,
      media,
      signal: new AbortController().signal,
      now: () => FINISHED_AT,
    });
    expect(outcome).toEqual({
      kind: "failed",
      error: "This browser cannot encode H.264 video",
    });
    expect(puts).toHaveLength(0);
  });

  test("an abort during the join is aborted, not failed, and stores nothing", async () => {
    const { media, puts } = memoryMedia({ a: new Blob(["a"]) });
    const controller = new AbortController();
    const { joinVideos } = recordingJoin(
      (args) =>
        new Promise((_resolve, reject) => {
          args.signal.addEventListener("abort", () =>
            reject(args.signal.reason)
          );
          controller.abort();
        })
    );
    const outcome = await renderMergedVideo({
      inputs: [video("a")],
      seamless: true,
      loop: true,
      joinVideos,
      media,
      signal: controller.signal,
      now: () => FINISHED_AT,
    });
    expect(outcome).toEqual({ kind: "aborted" });
    expect(puts).toHaveLength(0);
  });

  test("an abort that lands as the join finishes stores nothing", async () => {
    const { media, puts } = memoryMedia({ a: new Blob(["a"]) });
    const controller = new AbortController();
    const { joinVideos } = recordingJoin(async () => {
      controller.abort();
      return okJoin;
    });
    const outcome = await renderMergedVideo({
      inputs: [video("a")],
      seamless: true,
      loop: true,
      joinVideos,
      media,
      signal: controller.signal,
      now: () => FINISHED_AT,
    });
    expect(outcome).toEqual({ kind: "aborted" });
    expect(puts).toHaveLength(0);
  });

  test("stopping during the device write cannot publish the obsolete render", async () => {
    const { media } = memoryMedia({ a: new Blob(["a"]) });
    const controller = new AbortController();
    const { joinVideos } = recordingJoin(okJoin);
    const outcome = await renderMergedVideo({
      inputs: [video("a")],
      seamless: false,
      loop: false,
      signal: controller.signal,
      joinVideos,
      now: () => FINISHED_AT,
      media: {
        ...media,
        put: async () => {
          controller.abort();
          return "obsolete";
        },
      },
    });
    expect(outcome).toEqual({ kind: "aborted" });
  });

  test("a join that breaks part-way fails with its message", async () => {
    const { media } = memoryMedia({ a: new Blob(["a"]) });
    const { joinVideos } = recordingJoin(() =>
      Promise.reject(new Error("Decoder error"))
    );
    const outcome = await renderMergedVideo({
      inputs: [video("a")],
      seamless: true,
      loop: true,
      joinVideos,
      media,
      signal: new AbortController().signal,
      now: () => FINISHED_AT,
    });
    expect(outcome).toEqual({ kind: "failed", error: "Decoder error" });
  });
});
