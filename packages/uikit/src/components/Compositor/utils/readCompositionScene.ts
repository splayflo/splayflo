import {
  COMPOSITION_LIMITS,
  FRAME_PRESET_IDS,
  PALETTE_COLORS,
} from "@/components/Compositor/constants";
import type {
  CompositionLayer,
  CompositionMark,
  CompositionScene,
} from "@/components/Compositor/types";
import { isRecord } from "./isRecord";
import { readCompositionLayerSettings } from "./readCompositionLayerSettings";
import { readCompositionMark } from "./readCompositionMark";

export function readCompositionScene(
  value: unknown
): CompositionScene | undefined {
  if (!isRecord(value) || value.version !== 1) {
    return undefined;
  }
  const {
    frame: rawFrame,
    background: rawBackground,
    tagsShown,
    sceneNote,
  } = value;
  const frame = FRAME_PRESET_IDS.find((id) => id === rawFrame);
  const background =
    rawBackground === "transparent"
      ? "transparent"
      : PALETTE_COLORS.find((name) => name === rawBackground);
  if (
    frame === undefined ||
    background === undefined ||
    typeof tagsShown !== "boolean" ||
    typeof sceneNote !== "string" ||
    sceneNote.length > COMPOSITION_LIMITS.textLength ||
    !Array.isArray(value.layers) ||
    !Array.isArray(value.marks)
  ) {
    return undefined;
  }
  const rawLayers: unknown[] = value.layers;
  const rawMarks: unknown[] = value.marks;
  if (rawMarks.length > COMPOSITION_LIMITS.marks) {
    return undefined;
  }
  const layers: CompositionLayer[] = [];
  for (const item of rawLayers) {
    const settings = readCompositionLayerSettings(item);
    if (
      !(
        isRecord(item) &&
        typeof item.id === "string" &&
        item.id !== "" &&
        settings
      )
    ) {
      return undefined;
    }
    layers.push({ id: item.id, ...settings });
  }
  const marks: CompositionMark[] = [];
  for (const item of rawMarks) {
    const mark = readCompositionMark(item);
    if (!mark) {
      return undefined;
    }
    marks.push(mark);
  }
  const ids = [...layers.map((layer) => layer.id), ...marks.map((m) => m.id)];
  if (new Set(ids).size !== ids.length) {
    return undefined;
  }
  return { version: 1, frame, background, layers, marks, tagsShown, sceneNote };
}
