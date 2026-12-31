import type { SceneView } from "@/components/NodeUI/presets/ParallaxScene/ParallaxSceneCard/ParallaxSceneCard.types";
import { StageStatus } from "@/components/NodeUI/presets/StageStatus";

/** What the stage shows while there is no scene to draw. The empty hint is the Inputs row's, so it is not said twice. */
export function SceneViewPanel({ view }: { view: SceneView }) {
  if (view.phase === "empty") {
    return <StageStatus title="Nothing wired yet" tone="idle" />;
  }
  if (view.phase === "waiting") {
    return <StageStatus title="Waiting for images" tone="busy" />;
  }
  if (view.phase === "loading") {
    return <StageStatus title="Loading the scene…" tone="busy" />;
  }
  if (view.phase === "problem") {
    return <StageStatus title={view.message} tone="danger" />;
  }
  return null;
}
