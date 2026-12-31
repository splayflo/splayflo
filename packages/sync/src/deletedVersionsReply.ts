import type {
  DeletedCanvasEntry,
  DeletedCanvasVersions,
  DeletedVersionsReply,
} from "./types";

/** The body of `POST /versions/deleted` (versions spec §4) for the core's deleted canvases: the route and the fake sync server both answer through it. */
export function deletedVersionsReply(
  canvases: readonly DeletedCanvasVersions[]
): DeletedVersionsReply {
  // Each canvas's versions come newest first: its time is the newest one's,
  // its name the newest name any of them holds.
  return {
    canvases: canvases.flatMap(
      ({ canvasId, versions }): DeletedCanvasEntry[] => {
        const [newest] = versions;
        return newest === undefined
          ? []
          : [
              {
                canvasId,
                name:
                  versions.find((version) => version.canvasName !== null)
                    ?.canvasName ?? null,
                createdAt: newest.createdAt,
                versions: versions.map((version) => ({
                  deletedBy: version.deletedBy,
                  device: version.device,
                  createdAt: version.createdAt,
                })),
              },
            ];
      }
    ),
  };
}
