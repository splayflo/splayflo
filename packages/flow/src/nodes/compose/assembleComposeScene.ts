import { type CompositionScene, defaultLayer } from "@splayflo/uikit";
import type { ComposeInput, ComposeSceneFields } from "./types";

/**
 * The whole scene: node data's fields and one layer per input in wire order,
 * each layer's id its edge id (spec, "Where the scene lives"). An input with
 * no settings, or settings that do not read, gets the starting layer, sized
 * from its image's MediaRef.
 */
export function assembleComposeScene(
  fields: ComposeSceneFields,
  inputs: readonly Pick<ComposeInput, "edgeId" | "settings" | "image">[]
): CompositionScene {
  return {
    version: 1,
    ...fields,
    layers: inputs.map((input) =>
      input.settings
        ? { id: input.edgeId, ...input.settings }
        : defaultLayer(
            input.edgeId,
            input.image
              ? {
                  source: {
                    width: input.image.width,
                    height: input.image.height,
                  },
                }
              : {},
            fields.frame
          )
    ),
  };
}
