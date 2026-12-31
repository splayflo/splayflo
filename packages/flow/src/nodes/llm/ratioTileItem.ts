import type { RatioTileItem } from "@splayflo/uikit";

const RATIO_PATTERN = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/;
const ORIENTED_SIZE_PATTERN = /^(portrait|landscape)_(\d+)_(\d+)$/;

/**
 * Turns one setting value into a tile. A "W:H" ratio draws as itself; fal's
 * named sizes (`square_hd`, `portrait_4_3`, ...) are labelled by the W:H they
 * produce — fal's `portrait_4_3` is a 3:4 image — and keep their full name for
 * assistive tech. Anything else gets a tile with no shape.
 */
export function ratioTileItem(option: string): RatioTileItem {
  const ratio = RATIO_PATTERN.exec(option);
  if (ratio !== null) {
    return {
      value: option,
      label: option,
      ratio: { width: Number(ratio[1]), height: Number(ratio[2]) },
    };
  }
  if (option === "square") {
    return {
      value: option,
      label: "1:1",
      ariaLabel: "Square",
      ratio: { width: 1, height: 1 },
    };
  }
  if (option === "square_hd") {
    return {
      value: option,
      label: "1:1 HD",
      ariaLabel: "Square HD",
      ratio: { width: 1, height: 1 },
    };
  }
  const oriented = ORIENTED_SIZE_PATTERN.exec(option);
  if (oriented !== null) {
    const [, orientation, first, second] = oriented;
    const long = Math.max(Number(first), Number(second));
    const short = Math.min(Number(first), Number(second));
    const portrait = orientation === "portrait";
    const width = portrait ? short : long;
    const height = portrait ? long : short;
    return {
      value: option,
      label: `${width}:${height}`,
      ariaLabel: `${portrait ? "Portrait" : "Landscape"} ${long}:${short}`,
      ratio: { width, height },
    };
  }
  return { value: option, label: option };
}
