import { loadImage } from "@splayflo/depth-scene";
import type { PageResponse } from "@splayflo/wire";

/**
 * Loads the page's picture and depth map. The picture is named by the page,
 * so the flat picture the kit shows when the room cannot be drawn has alt
 * text; the depth map is never shown and carries none.
 */
export async function loadPagePictures(
  page: PageResponse,
  load: (src: string) => Promise<HTMLImageElement> = loadImage
): Promise<{ picture: HTMLImageElement; depth: HTMLImageElement }> {
  const [picture, depth] = await Promise.all([
    load(page.picture),
    load(page.depth),
  ]);
  picture.alt = page.name;
  return { picture, depth };
}
