import { TAG_FONT_SIZE, TEXT_SIZE_PX } from "@/components/Compositor/constants";
import type {
  CompositionScene,
  FontRequest,
} from "@/components/Compositor/types";
import { listedMarks } from "./listedMarks";

/** The font subsets a render needs: every visible text mark, and the tag digits. */
export function fontRequests(
  scene: CompositionScene,
  marks: boolean
): FontRequest[] {
  if (!marks) {
    return [];
  }
  const requests = scene.marks.flatMap((mark) =>
    mark.kind === "text" && !mark.hidden
      ? [{ text: mark.text, sizePx: TEXT_SIZE_PX[mark.size] }]
      : []
  );
  const listed = scene.tagsShown ? listedMarks(scene) : [];
  if (listed.length > 0) {
    requests.push({
      text: listed.map(({ number }) => String(number)).join(""),
      sizePx: TAG_FONT_SIZE,
    });
  }
  return requests;
}
