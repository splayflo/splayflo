const RECOVERED_NAME_PATTERN = /^Recovered canvas (\d+)$/;

/** The number the next "Recovered canvas N" takes, after any already listed. */
export function nextRecoveredCanvasNumber(
  canvases: readonly { name: string }[]
): number {
  let max = 0;
  for (const canvas of canvases) {
    const match = RECOVERED_NAME_PATTERN.exec(canvas.name);
    if (match?.[1]) {
      max = Math.max(max, Number.parseInt(match[1], 10));
    }
  }
  return max + 1;
}
