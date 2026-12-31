import type { ProceduralMotionScene } from "@/components/NodeUI/presets/ProceduralMotion/ProceduralMotion.types";

/** In master pixels, so preview guides, endpoint WebPs and MP4 share one crop. */
export function getMotionFraming(scene: ProceduralMotionScene) {
  const wide =
    scene.framing?.source === "wide" ||
    scene.generator === "paper-throat" ||
    scene.generator === "resonance-plate" ||
    scene.generator === "copper-sand";
  const source = wide
    ? { width: 1536, height: 864 }
    : { width: 508, height: 1024 };
  const output = wide ? { width: 486, height: 864 } : source;
  const travel = Math.max(0, Math.min(1, scene.framing?.cropX ?? 0.5));
  const x = Math.round((source.width - output.width) * travel);
  return { wide, source, output, crop: { x, y: 0, ...output } };
}
