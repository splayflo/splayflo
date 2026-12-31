import type { FlowNodeDefinition } from "@splayflo/flow";
import {
  CINEMATIC_STYLE_IMAGE_HANDLE,
  CINEMATIC_STYLE_OUT_HANDLE,
} from "@/components/Flow/constants";
import { CinematicStyleFlowNode } from "./CinematicStyleFlowNode";
import {
  CINEMATIC_STYLE_LOCAL_KEYS,
  CINEMATIC_STYLE_UNDOABLE_KEYS,
  DEFAULT_CINEMATIC_STYLE_SETTINGS,
} from "./constants";

export const CINEMATIC_STYLE_DEFINITION = {
  kind: "cinematicStyle",
  title: "Cinematic Style",
  pickerGroup: "Sources",
  defaultPosition: { x: -360, y: 300 },
  createState: () => ({
    kind: "cinematicStyle",
    name: "",
    nameCleared: false,
    ...DEFAULT_CINEMATIC_STYLE_SETTINGS,
    imagePoints: [],
    value: "",
  }),
  inputs: [CINEMATIC_STYLE_IMAGE_HANDLE],
  outputs: [CINEMATIC_STYLE_OUT_HANDLE],
  undoableDataKeys: CINEMATIC_STYLE_UNDOABLE_KEYS,
  localDataKeys: CINEMATIC_STYLE_LOCAL_KEYS,
  component: CinematicStyleFlowNode,
} satisfies FlowNodeDefinition<Record<string, unknown>>;
