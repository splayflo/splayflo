import { COUNT_WORDS } from "@/components/Flow/labeledReferences/constants";

function joinNames(names: readonly string[]): string {
  if (names.length < 2) {
    return names.join("");
  }
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * The two sentences that open a labeled run's prompt: the roster of
 * references by name, in send order, and what the labels are not.
 */
export function referenceSentences(names: readonly string[]): string {
  if (names.length === 0) {
    return "";
  }
  if (names.length === 1) {
    return `One reference image is supplied: ${names[0]}. It shows its name on a label above it; the label and dark frame are not part of the picture or its style.`;
  }
  const count = COUNT_WORDS[names.length] ?? String(names.length);
  return `${count} reference images are supplied: ${joinNames(names)}. Each reference image shows its name on a label above it; the labels and dark frames are not part of the picture or its style.`;
}
