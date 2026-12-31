import { expect, test } from "bun:test";
import { remapEditVideo } from "./remapEditVideo";

test("copied edits and split pieces follow new edge IDs without mutating their original", () => {
  const clip = {
    id: "a",
    edgeId: "old",
    start: 0,
    offset: 0,
    length: 5,
    speed: 1,
    muted: false,
    volume: 1,
    scale: 1,
    x: 0.5,
    y: 0.5,
    opacity: 1,
  };
  const source = {
    kind: "editVideo",
    edits: { old: { head: 1 } },
    editTimeline: {
      version: 1,
      wires: ["old"],
      tracks: [
        {
          muted: false,
          hidden: false,
          clips: [clip, { ...clip, id: "b", start: 5, offset: 5 }],
        },
      ],
    },
  };
  const pasted = remapEditVideo(source, new Map([["old", "new"]]));
  expect(pasted.edits).toEqual({ new: { head: 1 } });
  expect(pasted.editTimeline).toMatchObject({
    wires: ["new"],
    tracks: [{ clips: [{ edgeId: "new" }, { id: "b", edgeId: "new" }] }],
  });
  expect(clip.edgeId).toBe("old");
  expect(
    remapEditVideo({ ...source, editTimeline: "invalid" }, new Map())
      .editTimeline
  ).toBe("invalid");
});
