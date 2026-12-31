import type { ClipGap } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

function joinWords(words: readonly string[]): string {
  if (words.length <= 1) {
    return words.join("");
  }
  return `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

const seconds = (time: number) => `${time.toFixed(1)} s`;

/** "At 4.2 s the painting runs out at the top. Move the camera less or zoom in." */
export function gapMessage(gap: ClipGap): string {
  const when =
    gap.from === gap.to
      ? `At ${seconds(gap.from)}`
      : `From ${seconds(gap.from)} to ${seconds(gap.to)}`;
  const sides = gap.edges.filter((edge) => edge !== "inside");
  const what =
    sides.length === 0
      ? "there is an empty area inside the frame"
      : `the painting runs out at the ${joinWords(sides)}`;
  return `${when} ${what}. Move the camera less or zoom in.`;
}
