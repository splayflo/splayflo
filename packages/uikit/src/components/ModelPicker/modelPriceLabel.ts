import type { ModelSummary } from "@splayflo/models";
import { formatImagePrice } from "./formatImagePrice";
import { formatPrice } from "./formatPrice";

export function modelPriceLabel(model: ModelSummary): string {
  if (model.outputModality === "image" && model.imagePrice !== 0) {
    return formatImagePrice(model.imagePrice);
  }
  return formatPrice(model.promptPrice);
}
