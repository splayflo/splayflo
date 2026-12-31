import {
  FIT_VIEW_OPTIONS,
  SHOW_CASCADE_BLOCK_MS,
} from "@/editor/components/FlowEditor/constants";

type Camera = {
  fitView: (options: {
    nodes: { id: string }[];
    padding: number;
    maxZoom: number;
    duration: number;
  }) => Promise<boolean>;
  getZoom: () => number;
};

/**
 * Brings every blocker into view. The current zoom is the ceiling, so Show
 * pans, and zooms out only when the blockers do not fit. The move is the
 * `camera` pattern: instant under reduce motion (`reduced`).
 */
export function showCascadeBlockers(
  camera: Camera,
  nodeIds: readonly string[],
  reduced: boolean
): void {
  camera
    .fitView({
      nodes: nodeIds.map((id) => ({ id })),
      padding: FIT_VIEW_OPTIONS.padding,
      maxZoom: camera.getZoom(),
      duration: reduced ? 0 : SHOW_CASCADE_BLOCK_MS,
    })
    .catch(() => undefined);
}
