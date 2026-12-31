import type { SceneLayerSettings, SceneObjectSettings } from "@splayflo/uikit";

/** The settings a wire holds, under its socket's key. */
export type SceneWireSetting =
  | { key: "parallaxLayer"; value: SceneLayerSettings }
  | { key: "parallaxObject"; value: SceneObjectSettings };

type SceneEdge = {
  id: string;
  target: string;
  targetHandle?: string | null;
  data?: Record<string, unknown>;
};

/**
 * A layer's or a thing's settings written on its wire, the one with that id
 * on that socket. An old scene's `parallaxRow` leaves every wire into the
 * scene's sockets in the same write (spec, "Old scenes": nothing of the old
 * data stays), so it goes inside the scene's own undo step. Other wires keep
 * their objects.
 */
export function writeSceneWire<E extends SceneEdge>(
  edges: readonly E[],
  {
    nodeId,
    sockets,
    edgeId,
    handle,
    setting,
  }: {
    nodeId: string;
    /** The scene's Scene and Moving things handles. */
    sockets: readonly string[];
    edgeId: string;
    handle: string;
    setting: SceneWireSetting;
  }
): E[] {
  return edges.map((edge) => {
    if (
      edge.target !== nodeId ||
      !sockets.some((socket) => socket === edge.targetHandle)
    ) {
      return edge;
    }
    const data = edge.data ?? {};
    const own = edge.id === edgeId && edge.targetHandle === handle;
    if (!(own || "parallaxRow" in data)) {
      return edge;
    }
    const kept = Object.fromEntries(
      Object.entries(data).filter(([key]) => key !== "parallaxRow")
    );
    return {
      ...edge,
      data: own ? { ...kept, [setting.key]: setting.value } : kept,
    };
  });
}
