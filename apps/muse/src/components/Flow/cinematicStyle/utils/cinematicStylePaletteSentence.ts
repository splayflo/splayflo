import { colorTone, nameColor, TONE_ORDER } from "@splayflo/uikit";
import { CINEMATIC_STYLE_WORDING } from "../constants";

function joinAnd(items: readonly string[]): string {
  if (items.length <= 1) {
    return items.join("");
  }
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** "Color palette: shadows dark teal (#0E3B43); midtones …; highlights …."
 *  Grouped by tone, darkest first; empty for no colors. */
export function cinematicStylePaletteSentence(
  colors: readonly string[]
): string {
  const groups = TONE_ORDER.flatMap((tone) => {
    const named = colors
      .filter((color) => colorTone(color) === tone)
      .map((color) => `${nameColor(color)} (${color})`);
    return named.length === 0 ? [] : [`${tone} ${joinAnd(named)}`];
  });
  return groups.length === 0
    ? ""
    : `${CINEMATIC_STYLE_WORDING.palette} ${groups.join("; ")}.`;
}
