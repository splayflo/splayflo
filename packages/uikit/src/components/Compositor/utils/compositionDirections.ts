import {
  COLOUR_WORDS,
  FRAME_PRESETS,
  KIND_WORDS,
} from "@/components/Compositor/constants";
import type { CompositionScene } from "@/components/Compositor/types";
import { flattenNote } from "./flattenNote";
import { frameCellName } from "./frameCellName";
import { listedMarks } from "./listedMarks";
import { markCellPoint } from "./markCellPoint";

export function compositionDirections(
  scene: CompositionScene
): string | undefined {
  const parts: string[] = [];
  const sceneNote = scene.sceneNote.trim();
  if (sceneNote !== "") {
    parts.push(sceneNote);
  }
  const listed = listedMarks(scene);
  if (listed.length > 0) {
    const frame = FRAME_PRESETS[scene.frame];
    const lines = listed.map(({ mark, number }) => {
      const colour = COLOUR_WORDS[mark.color];
      const note = flattenNote(mark.note);
      if (mark.kind === "arrow") {
        return `${number}. ${colour} arrow, from ${frameCellName(mark.from, frame)} to ${frameCellName(mark.to, frame)}: ${note}`;
      }
      const position = frameCellName(markCellPoint(mark, frame), frame);
      return `${number}. ${colour} ${KIND_WORDS[mark.kind]}, ${position}: ${note}`;
    });
    const opening = scene.tagsShown
      ? "Numbered marks on the image:"
      : "Marks on the image:";
    parts.push([opening, ...lines].join("\n"));
  }
  return parts.length > 0 ? parts.join("\n\n") : undefined;
}
