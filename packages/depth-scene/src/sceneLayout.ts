import type { SceneLayout, Size } from "./types";

/** The picture's size on the stage and the room left to pan on each side. */
export function sceneLayout(
  stage: Size,
  picture: Size,
  fit: "cover" | "contain"
): SceneLayout {
  const across = stage.width / picture.width;
  const down = stage.height / picture.height;
  const scale =
    fit === "cover" ? Math.max(across, down) : Math.min(across, down);
  const width = picture.width * scale;
  const height = picture.height * scale;
  return {
    width,
    height,
    spareX: Math.max(0, (width - stage.width) / 2),
    spareY: Math.max(0, (height - stage.height) / 2),
  };
}
