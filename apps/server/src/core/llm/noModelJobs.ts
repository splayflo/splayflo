import type { GatewayVideoPort } from "@/core/llm/video/types";

/**
 * The 3D model handler of a host that makes none: it refuses in the same call,
 * unbilled, as Anthropic's image and video handlers refuse.
 */
export const noModelJobs: GatewayVideoPort = {
  kind: "synchronous",
  generate: async () => ({
    ok: false,
    certainty: "rejected",
    error: "This host makes no 3D models",
  }),
};
