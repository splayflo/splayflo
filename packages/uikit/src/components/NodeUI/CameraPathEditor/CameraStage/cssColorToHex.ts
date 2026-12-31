/** The slice of a 2D canvas this reads; a test hands in its own. */
type CanvasLike = {
  width: number;
  height: number;
  getContext: (
    kind: "2d",
    options: { willReadFrequently: boolean }
  ) => {
    fillStyle: string | CanvasGradient | CanvasPattern;
    fillRect: (x: number, y: number, width: number, height: number) => void;
    getImageData: (
      x: number,
      y: number,
      width: number,
      height: number
    ) => { data: ArrayLike<number> };
  } | null;
};

function hexByte(value: number | undefined): string {
  return (value ?? 0).toString(16).padStart(2, "0");
}

/**
 * Any CSS color the browser can paint, oklch included, as `#rrggbb` for WebGL:
 * paints one pixel and reads it back. `fallback` when there is no 2D canvas.
 */
export function cssColorToHex(
  value: string,
  fallback: string,
  createCanvas: () => CanvasLike = () => document.createElement("canvas")
): string {
  const canvas = createCanvas();
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null || value === "") {
    return fallback;
  }
  context.fillStyle = fallback;
  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);
  const { data } = context.getImageData(0, 0, 1, 1);
  return `#${hexByte(data[0])}${hexByte(data[1])}${hexByte(data[2])}`;
}
