import type { SceneStatus } from "@/components/NodeUI/presets/ParallaxScene/ParallaxSceneCard/ParallaxSceneCard.types";

/** The one status line under the picture (spec, "Messages"): the host's problem, else the scene's warning, else a failed render, else a failed GIF. */
export function sceneStatus({
  problem,
  warning,
  failure,
  gifError,
}: {
  problem: SceneStatus | null;
  warning: string | null;
  failure: string | null;
  gifError: string | null;
}): SceneStatus | null {
  if (problem) {
    return problem;
  }
  if (warning) {
    return { text: warning, tone: "warning" };
  }
  if (failure) {
    return {
      text: `Render failed: ${failure}. Press Render to try again.`,
      tone: "danger",
    };
  }
  if (gifError) {
    return { text: `GIF failed: ${gifError}`, tone: "danger" };
  }
  return null;
}
