import { REPLACEMENT_PROMPT } from "./replacementGuidance";
import type { ReplacePlan } from "./types";

export { REPLACEMENT_PROMPT } from "./replacementGuidance";

export function replacementPrompt(plan: ReplacePlan): string {
  return `${REPLACEMENT_PROMPT}\n\n${plan.pairs
    .map((pair, index) => {
      const regions = plan.regions[index];
      if (!regions?.length) {
        throw new Error("A replacement target is missing.");
      }
      const referenceIndex = plan.referenceIndices[index];
      if (!pair.textOnly && typeof referenceIndex !== "number") {
        throw new Error("A replacement reference is missing.");
      }
      const directive = pair.textOnly
        ? "Text-only edit."
        : `Use image ${referenceIndex}.`;
      return `## Replacement ${index + 1}: ${regions.map((region) => region.name).join(" + ")}\n${directive}\n${regions.map((region) => `Selected area ${region.name} (x, y, width, height, normalized 0–1): ${[region.x, region.y, region.width, region.height].join(", ")}.`).join("\n")}\n${pair.note.trim() ? `Additional instructions: ${pair.note.trim()}\n` : ""}`;
    })
    .join("\n")}`;
}
