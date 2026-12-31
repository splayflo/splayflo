import type { ClipEdit } from "@splayflo/flow";
import { buildEditTimeline, type EditFrame } from "./buildEditTimeline";
import type { EditTrack } from "./indexEditTracks";

/** Index the retimed source frames once. Moving or splitting a placement
 * never scans the source video or reconstructs its sound. */
export function buildSourceClock(
  tracks: readonly EditTrack[],
  edits: readonly ClipEdit[],
  seamless: boolean,
  dropFinal: boolean,
  fps: number,
  order?: { wires: readonly string[]; edgeIds: readonly string[] }
) {
  // Source curves and frame drops span inputs. Keep their original order
  // while pointing the decoder and clip audio at the current wire indices.
  const index = new Map(order?.edgeIds.map((id, i) => [id, i]));
  const indices = order
    ? [...new Set([...order.wires, ...order.edgeIds])].flatMap(
        (id) => index.get(id) ?? []
      )
    : tracks.map((_, i) => i);
  const sorted = indices.map((i) => tracks[i]);
  const frames = buildEditTimeline(
    { tracks: sorted, fps },
    indices.map((i) => edits[i]),
    seamless,
    dropFinal
  );
  const pictures: EditFrame[][] = tracks.map(() => []);
  for (const picture of frames) {
    picture.clip = indices[picture.clip];
    pictures[picture.clip].push(picture);
  }
  return { frames, pictures, indices };
}
