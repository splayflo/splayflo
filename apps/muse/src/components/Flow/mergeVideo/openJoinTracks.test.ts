import { beforeEach, expect, mock, test } from "bun:test";

function track(width: number, height: number, fps: number, decodable = true) {
  return {
    displayWidth: width,
    displayHeight: height,
    computePacketStats: async () => ({
      averagePacketRate: fps,
      averageBitrate: 500_000,
    }),
    canDecode: async () => decodable,
  };
}

// Supply only the demuxer's metadata. The real input checks decide which
// tracks can be combined and when the caller owns the open readers.
const readers: ReturnType<typeof track>[] = [];
const disposed = mock(() => undefined);
const actual = { ...(await import("mediabunny")) };
mock.module("mediabunny", () => ({
  ...actual,
  Input: class {
    readonly video = readers.shift();
    async getPrimaryVideoTrack() {
      return this.video;
    }
    dispose = disposed;
  },
}));
const { openJoinTracks } = await import("./openJoinTracks");

beforeEach(() => {
  readers.length = 0;
  disposed.mockClear();
});

test("only Edit Video fits mixed input sizes and frame rates to the first clip", async () => {
  const inputs = [new Blob(), new Blob()];
  const signal = new AbortController().signal;
  const first = track(320, 180, 24);
  const second = track(160, 120, 12);
  readers.push(first, second);
  expect(await openJoinTracks(inputs, signal)).toEqual({
    ok: false,
    error: "Input 2 is 160×120 at 12 fps; input 1 is 320×180 at 24 fps.",
  });
  expect(disposed).toHaveBeenCalledTimes(2);

  readers.push(first, second);
  const opened = await openJoinTracks(inputs, signal, "edit");
  if (!opened.ok) {
    throw new Error(opened.error);
  }
  expect(opened).toMatchObject({ width: 320, height: 180, fps: 24 });
  expect(opened.tracks.map(({ fps }) => fps)).toEqual([24, 12]);
  expect(disposed).toHaveBeenCalledTimes(2);
  opened.close();
  expect(disposed).toHaveBeenCalledTimes(4);
});

test("Edit Video also checks that the browser can decode later clips", async () => {
  readers.push(track(320, 180, 24), track(160, 120, 12, false));
  const result = await openJoinTracks(
    [new Blob(), new Blob()],
    new AbortController().signal,
    "edit"
  );
  expect(result).toEqual({
    ok: false,
    error: "This browser cannot decode input 2",
  });
  expect(disposed).toHaveBeenCalledTimes(2);
});

test("an aborted reader stops before scanning its first asset", async () => {
  const stop = new AbortController();
  stop.abort(new Error("Editor closed"));
  await expect(
    openJoinTracks([new Blob(["bad"])], stop.signal)
  ).rejects.toThrow("Editor closed");
  expect(disposed).not.toHaveBeenCalled();
});
