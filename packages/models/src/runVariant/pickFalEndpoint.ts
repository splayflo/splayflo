import type { FalEndpoint, FalModelEntry } from "../types";

/**
 * The endpoint a fal run uses: `camera` when a camera path is sent, else
 * `text` without an input image and `image` with one. `undefined` means the
 * model has no endpoint for those inputs. The server submits to this endpoint
 * and the node shows it, so both read the same choice.
 */
export function pickFalEndpoint(
  entry: FalModelEntry,
  hasImageInput: boolean,
  hasCameraPath = false
): FalEndpoint | undefined {
  if (hasCameraPath) {
    return entry.camera;
  }
  return hasImageInput ? entry.image : entry.text;
}
