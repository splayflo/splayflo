import { readEditArrangement } from "@/nodes/mergeVideo/readEditArrangement";
import { isRecord } from "@/utils/isRecord";

/** A pasted cut follows the copied wires, including multiple uses of one input. */
export function remapEditVideo(
  data: Record<string, unknown>,
  edgeIds: ReadonlyMap<string, string>
) {
  if (data.kind !== "editVideo") {
    return data;
  }
  const to = (id: string) => edgeIds.get(id) ?? id;
  const layout = readEditArrangement(data.editTimeline);
  return {
    ...data,
    ...(isRecord(data.edits) && {
      edits: Object.fromEntries(
        Object.entries(data.edits).map(([id, edit]) => [to(id), edit])
      ),
    }),
    ...(layout && {
      editTimeline: {
        ...layout,
        wires: layout.wires.map(to),
        tracks: layout.tracks.map((track) => ({
          ...track,
          clips: track.clips.map((clip) => ({
            ...clip,
            edgeId: to(clip.edgeId),
          })),
        })),
      },
    }),
  };
}
