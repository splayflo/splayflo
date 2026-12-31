import { IMAGE_UPSCALE_IN } from "./constants";

/** Validate all incoming wires, including undeclared handles from restored graphs. */
export function validateImageUpscaleConnections(
  edges: readonly { targetHandle?: string | null }[]
): "invalid-connection" | "one-image-required" | null {
  if (edges.some((edge) => edge.targetHandle !== IMAGE_UPSCALE_IN)) {
    return "invalid-connection";
  }
  return edges.length === 1 ? null : "one-image-required";
}
