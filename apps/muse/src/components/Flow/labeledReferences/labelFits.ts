import { canvasMeasure } from "@/components/Flow/labeledReferences/canvasMeasure";
import type {
  FrameFit,
  MeasureText,
} from "@/components/Flow/labeledReferences/types";
import { labelText } from "@/components/Flow/labeledReferences/utils/labelText";
import { planLabelFrame } from "@/components/Flow/labeledReferences/utils/planLabelFrame";

/** Whether a name fits on a picture's label (one or two lines at the floor size). */
export function labelFits(
  name: string,
  picture: { width: number; height: number },
  fit?: FrameFit,
  measure: MeasureText = canvasMeasure
): boolean {
  const plan = planLabelFrame({
    ...picture,
    label: labelText(name),
    measure,
    fit,
  });
  return !("refused" in plan);
}
