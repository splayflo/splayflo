import type { VideoPlacement } from "@splayflo/flow";
import { fitEditLayer } from "./fitEditLayer";
import type { VideoPlan } from "./resolveVideoTracks";
import type { EditVideoSources, SelectedClip } from "./types";

type Region = { left: number; top: number; right: number; bottom: number };

/** Match the compositor's fitted rectangles. Only fully opaque pictures
 * above the selected one intercept a pointer, and only where they overlap. */
export function getPictureHandle(
  plan: VideoPlan,
  sources: EditVideoSources,
  selected: SelectedClip | null,
  frame: number
) {
  const active = (item: VideoPlacement) =>
    frame >= item.start && frame < item.start + item.length;
  if (!(selected && "edgeId" in selected.clip)) {
    return null;
  }
  const { clip, index } = selected;
  const at = plan.index.get(clip.edgeId);
  if (
    at === undefined ||
    !clip.opacity ||
    !active(clip) ||
    plan.layout.tracks[index].hidden
  ) {
    return null;
  }
  const bounds = (item: VideoPlacement, i: number) =>
    fitEditLayer(
      item,
      sources,
      sources.tracks[i].width ?? sources.width,
      sources.tracks[i].height ?? sources.height
    );
  const rect = bounds(clip, at);
  if (rect.roomX < 1 && rect.roomY < 1) {
    return null;
  }
  let regions: Region[] = [
    { left: 0, top: 0, right: rect.width, bottom: rect.height },
  ];
  for (const higher of plan.layout.tracks.slice(index + 1)) {
    const cover = !higher.hidden && higher.clips.find(active);
    if (!cover || cover.opacity !== 1) {
      continue;
    }
    const i = plan.index.get(cover.edgeId);
    if (i === undefined) {
      continue;
    }
    const box = bounds(cover, i);
    const x = box.x - rect.x;
    const y = box.y - rect.y;
    regions = regions.flatMap((region) => {
      const left = Math.max(region.left, x);
      const top = Math.max(region.top, y);
      const right = Math.min(region.right, x + box.width);
      const bottom = Math.min(region.bottom, y + box.height);
      if (left >= right || top >= bottom) {
        return [region];
      }
      return [
        { ...region, bottom: top },
        { ...region, top: bottom },
        { left: region.left, top, right: left, bottom },
        { left: right, top, right: region.right, bottom },
      ].filter((piece) => piece.left < piece.right && piece.top < piece.bottom);
    });
  }
  return { at, clip, rect, regions };
}
