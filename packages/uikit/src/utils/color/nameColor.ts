import { COLOR_NAMES, NEUTRAL_CHROMA } from "./constants";
import { hexToOklab } from "./hexToOklab";
import type { Oklab } from "./types";

type Entry = { name: string; lab: Oklab; neutral: boolean };

const chroma = ([, a, b]: Oklab) => Math.hypot(a, b);

let entries: Entry[] | undefined;

function table(): Entry[] {
  entries ??= COLOR_NAMES.flatMap(([name, hex]) => {
    const lab = hexToOklab(hex);
    return lab === undefined
      ? []
      : [{ name, lab, neutral: chroma(lab) < NEUTRAL_CHROMA }];
  });
  return entries;
}

/** The nearest everyday name for a color, by OKLab distance. A near-gray is
 *  named only from the neutral names. Unreadable input names nothing. */
export function nameColor(hex: string): string {
  const lab = hexToOklab(hex);
  if (lab === undefined) {
    return "";
  }
  const neutral = chroma(lab) < NEUTRAL_CHROMA;
  let best = "";
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const entry of table()) {
    if (entry.neutral !== neutral) {
      continue;
    }
    const distance =
      (entry.lab[0] - lab[0]) ** 2 +
      (entry.lab[1] - lab[1]) ** 2 +
      (entry.lab[2] - lab[2]) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = entry.name;
    }
  }
  return best;
}
