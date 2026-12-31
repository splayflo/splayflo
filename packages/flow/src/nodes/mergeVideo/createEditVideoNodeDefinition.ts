import { createMergeVideoNodeDefinition } from "./createMergeVideoNodeDefinition";
import { createMergeVideoNodeState } from "./createMergeVideoNodeState";
import type { EditSequenceAudio, MergeVideoNodeConfig } from "./types";

export function createEditVideoNodeDefinition(
  config: MergeVideoNodeConfig &
    Required<Pick<MergeVideoNodeConfig, "Timeline">>
) {
  const base = createMergeVideoNodeDefinition(config);
  const keys = [...base.undoableDataKeys, "edits", "editAudio", "editTimeline"];
  return {
    ...base,
    kind: "editVideo",
    title: "Edit Video",
    allowReaderInspection: true,
    createState: () => ({
      ...createMergeVideoNodeState(),
      kind: "editVideo",
      seamless: false,
      loop: false,
      edits: {},
      editAudio: {
        version: 1,
        soundtrack: null,
        effects: [],
      } satisfies EditSequenceAudio,
    }),
    undoableDataKeys: keys,
    objectHistories: () => [{ name: "timeline", dataKeys: keys }],
  };
}
