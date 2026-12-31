import type {
  ProceduralMotionGenerator,
  ProceduralMotionRenderer,
} from "./ProceduralMotion.types";

export async function createProceduralMotionRenderer(
  generator: ProceduralMotionGenerator
): Promise<ProceduralMotionRenderer> {
  if (generator === "copper-sand") {
    const { createCopperSandRenderer } = await import(
      "./createCopperSandRenderer"
    );
    return createCopperSandRenderer();
  }
  if (generator === "paper-throat") {
    const { createPaperThroatRenderer } = await import(
      "./createPaperThroatRenderer"
    );
    return createPaperThroatRenderer();
  }
  if (generator === "resonance-plate") {
    const { createResonancePlateRenderer } = await import(
      "./createResonancePlateRenderer"
    );
    return createResonancePlateRenderer();
  }
  if (generator === "ink-flow") {
    const { createInkFlowRenderer } = await import("./createInkFlowRenderer");
    const renderer = await createInkFlowRenderer();
    return {
      canvas: renderer.canvas,
      dispose: renderer.dispose,
      draw: (frame, size) => {
        if (frame.kind !== "ink-flow") {
          throw new Error("Renderer and generator do not match.");
        }
        renderer.draw(frame, size);
      },
    };
  }
  const { createFoldedSurfaceRenderer } = await import(
    "./createFoldedSurfaceRenderer"
  );
  const renderer = await createFoldedSurfaceRenderer();
  return {
    canvas: renderer.canvas,
    dispose: renderer.dispose,
    draw: (frame, size) => {
      if (frame.kind !== "folded-surface") {
        throw new Error("Renderer and generator do not match.");
      }
      renderer.draw(frame, size);
    },
  };
}
