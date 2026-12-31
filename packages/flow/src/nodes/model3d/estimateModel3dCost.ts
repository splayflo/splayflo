import type { Model3dSettingsValues } from "@splayflo/uikit";
import {
  MODEL3D_MESSAGES,
  MODEL3D_MODEL_REFS,
  MODEL3D_RATES,
} from "./constants";
import type { Model3dCostEstimate, Model3dModelRef } from "./types";

/** fal's published price for a run; quads add nothing. Never estimated past it. */
export function estimateModel3dCost(
  modelRef: Model3dModelRef,
  settings: Partial<Model3dSettingsValues>
): Model3dCostEstimate {
  if (modelRef === MODEL3D_MODEL_REFS.sam) {
    return {
      kind: "price",
      usd: MODEL3D_RATES.sam.usd,
      note: MODEL3D_MESSAGES.samCostNote,
    };
  }
  if (modelRef === MODEL3D_MODEL_REFS.meshy) {
    return {
      kind: "price",
      usd: (settings.shouldTexture === false
        ? MODEL3D_RATES.meshyUntextured
        : MODEL3D_RATES.meshyTextured
      ).usd,
    };
  }
  switch (settings.texture ?? "standard") {
    case "none":
      return { kind: "price", usd: MODEL3D_RATES.tripoUntextured.usd };
    case "detailed":
      return { kind: "price", usd: MODEL3D_RATES.tripoDetailed.usd };
    case "extreme":
      return { kind: "price", usd: MODEL3D_RATES.tripoExtreme.usd };
    default:
      return { kind: "price", usd: MODEL3D_RATES.tripoFastOrStandard.usd };
  }
}
