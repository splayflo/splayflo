const RATIO = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/;

/**
 * The two sides of a `W:H` aspect setting, or undefined for a value that names
 * no shape (`auto`, `adaptive`) or a side of zero.
 */
export function parseAspectRatio(
  value: string
): { width: number; height: number } | undefined {
  const match = RATIO.exec(value);
  if (!match) {
    return undefined;
  }
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!(width > 0 && height > 0)) {
    return undefined;
  }
  return { width, height };
}
