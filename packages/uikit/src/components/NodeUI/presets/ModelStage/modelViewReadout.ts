import { azimuthViewLabel } from "@/components/NodeUI/CameraPathEditor/utils/azimuthViewLabel";
import { MODEL_VIEW_TOP_LABEL_ELEVATION } from "./constants";
import type { ModelView } from "./types";

/**
 * What the live view's readout says: the side the camera sees the model from
 * (Camera Path's names, or Top and Bottom when it looks steeply down or up),
 * and the azimuth, elevation and lens the View is drawn from, in whole numbers.
 */
export function modelViewReadout(view: ModelView): {
  name: string;
  numbers: string;
} {
  const azimuth = ((Math.round(view.azimuth) % 360) + 360) % 360;
  const elevation = Math.round(view.elevation);
  const name =
    view.elevation >= MODEL_VIEW_TOP_LABEL_ELEVATION
      ? "Top view"
      : view.elevation <= -MODEL_VIEW_TOP_LABEL_ELEVATION
        ? "Bottom view"
        : azimuthViewLabel(view.azimuth);
  return {
    name,
    numbers: `${azimuth}° · ${elevation}° · ${Math.round(view.lens)} mm`,
  };
}
