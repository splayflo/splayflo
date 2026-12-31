import type { FlowNodeDefinition } from "@splayflo/flow";
import {
  DEFAULT_SWATCH_COUNT,
  PALETTE_EXTRACTOR_KIND,
  PALETTE_IMAGE_IN,
  PALETTE_MARKDOWN_OUT,
} from "./constants";
import { PaletteExtractorFlowNode } from "./PaletteExtractorFlowNode";

export const PALETTE_EXTRACTOR_DEFINITION = {
  kind: PALETTE_EXTRACTOR_KIND,
  title: "Palette Extractor",
  pickerGroup: "Combine",
  defaultPosition: { x: -360, y: 300 },
  inputs: [PALETTE_IMAGE_IN],
  requiredInputs: [PALETTE_IMAGE_IN],
  isExcludedInput: ({ targetHandle }) => targetHandle !== PALETTE_IMAGE_IN,
  outputs: [PALETTE_MARKDOWN_OUT],
  outputLabels: { [PALETTE_MARKDOWN_OUT]: "Markdown" },
  undoableDataKeys: ["swatchCount"],
  localDataKeys: ["value"],
  createState: () => ({
    kind: PALETTE_EXTRACTOR_KIND,
    name: "",
    nameCleared: false,
    swatchCount: DEFAULT_SWATCH_COUNT,
  }),
  component: PaletteExtractorFlowNode,
} satisfies FlowNodeDefinition<Record<string, unknown>>;
