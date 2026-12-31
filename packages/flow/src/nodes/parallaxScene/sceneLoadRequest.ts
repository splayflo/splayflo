import type { DepthConvention } from "@splayflo/uikit";
import { fingerprintText } from "@/utils/fingerprintText";
import type { SceneLoadRequest, SceneLoadRow, ScenePlan } from "./types";

/**
 * What to decode for a ready plan: the Scene wires in wire order, then the
 * Moving things wires in wire order, each of its socket's kind. Its key
 * ignores names and every setting, so only a new image, shape mark, socket
 * or depth map reloads.
 */
export function sceneLoadRequest(
  plan: Extract<ScenePlan, { kind: "ready" }>,
  convention: DepthConvention
): SceneLoadRequest {
  const layers = plan.layers.flatMap((input): SceneLoadRow[] =>
    input.image
      ? [
          {
            key: input.edgeId,
            index: input.index,
            name: input.label,
            assetId: input.image.assetId,
            kind: "layer",
            otherShape: input.otherShape,
          },
        ]
      : []
  );
  const objects = plan.objects.flatMap((input): SceneLoadRow[] =>
    input.image
      ? [
          {
            key: input.edgeId,
            index: input.index,
            name: input.label,
            assetId: input.image.assetId,
            kind: "object",
            otherShape: false,
          },
        ]
      : []
  );
  const rows = [...layers, ...objects];
  const depth = plan.depth ? { assetId: plan.depth.assetId, convention } : null;
  return {
    key: fingerprintText(
      JSON.stringify({
        rows: rows.map((row) => [
          row.key,
          row.assetId,
          row.kind,
          row.otherShape,
        ]),
        depth,
        painting: plan.painting,
      })
    ),
    painting: plan.painting,
    rows,
    depth,
  };
}
