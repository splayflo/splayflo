import { expect, test } from "bun:test";
import { createHistoryHarness } from "@/canvasDoc/fakes/createHistoryHarness";
import { fieldScope } from "@/canvasHistory/scopePresets";
import { createEditVideoNodeDefinition } from "./createEditVideoNodeDefinition";

test("Edit Video keeps every frame by default and uses one undo history for its timeline", () => {
  const node = createEditVideoNodeDefinition({
    inHandle: "in",
    outHandle: "out",
    handleDatatypes: {},
    resolveSourcePayload: () => undefined,
    joinVideos: async () => ({ ok: false, error: "unused" }),
    Timeline: () => null,
  });
  expect(node.createState()).toMatchObject({
    kind: node.kind,
    loop: false,
    seamless: false,
    edits: {},
    editAudio: { version: 1, soundtrack: null, effects: [] },
  });
  expect(node.undoableDataKeys).toContain("edits");
  expect(node.undoableDataKeys).toContain("editAudio");
  expect(node.undoableDataKeys).toContain("editTimeline");
  expect(node.objectHistories()).toEqual([
    { name: "timeline", dataKeys: node.undoableDataKeys },
  ]);
  expect(node.localDataKeys).toEqual(["media", "renderKey"]);
  const h = createHistoryHarness(
    {
      nodes: [{ id: "v", data: node.createState(), position: { x: 0, y: 0 } }],
      edges: [],
    },
    {
      objectsOf: node.objectHistories,
      undoableKeysOf: () => [...node.undoableDataKeys, "name"],
    }
  );
  const timeline = h.history.objectHistory("v:timeline");
  const set = (key: string, value: unknown) =>
    h.history.record(
      "Change",
      () => h.setData("v", { ...h.node("v")?.data, [key]: value }),
      { scope: fieldScope("v", [key]) }
    );
  const layout = {
    version: 1,
    wires: [],
    tracks: [{ muted: true, hidden: false, clips: [] }],
  };
  set("editTimeline", layout);
  set("name", "Outside");
  expect(timeline.canUndo()).toBe(true);
  timeline.undo();
  expect(h.node("v")?.data.editTimeline).toBeUndefined();
  expect(h.node("v")?.data.name).toBe("Outside");
  expect(timeline.canUndo()).toBe(false);
  h.history.objectHistory("v:timeline").redo();
  expect(h.node("v")?.data.editTimeline).toEqual(layout);
  h.history.undo();
  expect(h.node("v")?.data.editTimeline).toBeUndefined();
});
