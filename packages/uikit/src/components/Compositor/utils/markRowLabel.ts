import { KIND_TITLES } from "@/components/Compositor/constants";
import type { CompositionMark } from "@/components/Compositor/types";

const TEXT_PREVIEW_LENGTH = 24;

/** What a mark is called in the layers list: its kind, or for text the start of it in quotes. */
export function markRowLabel(mark: CompositionMark): string {
  if (mark.kind !== "text") {
    return KIND_TITLES[mark.kind];
  }
  const preview =
    mark.text.length > TEXT_PREVIEW_LENGTH
      ? `${mark.text.slice(0, TEXT_PREVIEW_LENGTH)}…`
      : mark.text;
  return `“${preview}”`;
}
