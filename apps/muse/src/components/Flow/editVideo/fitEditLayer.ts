import type { VideoPlacement } from "@splayflo/flow";

/** Contain the whole picture. X and Y range over the room left on each axis. */
export function fitEditLayer(
  clip: Pick<VideoPlacement, "x" | "y" | "scale">,
  size: { width: number; height: number },
  sourceWidth: number,
  sourceHeight: number
) {
  const fit =
    clip.scale * Math.min(size.width / sourceWidth, size.height / sourceHeight);
  const width = sourceWidth * fit,
    height = sourceHeight * fit;
  const roomX = Math.max(0, size.width - width);
  const roomY = Math.max(0, size.height - height);
  return { x: roomX * clip.x, y: roomY * clip.y, width, height, roomX, roomY };
}
