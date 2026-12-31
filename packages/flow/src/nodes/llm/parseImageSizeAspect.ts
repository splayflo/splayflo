const ORIENTED = /^(landscape|portrait)_(\d+)_(\d+)$/;

/**
 * The shape a fal named image size asks for (`landscape_16_9`, `portrait_4_3`,
 * `square_hd`), or undefined for a size that names only a resolution (`2K`)
 * or nothing (`auto`). A portrait size names its long side first, as fal does:
 * `portrait_16_9` is 9:16.
 */
export function parseImageSizeAspect(
  value: string
): { width: number; height: number } | undefined {
  if (value === "square" || value === "square_hd") {
    return { width: 1, height: 1 };
  }
  const match = ORIENTED.exec(value);
  if (!match) {
    return undefined;
  }
  const long = Number(match[2]);
  const short = Number(match[3]);
  if (!(long > 0 && short > 0)) {
    return undefined;
  }
  return match[1] === "landscape"
    ? { width: long, height: short }
    : { width: short, height: long };
}
