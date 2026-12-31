import { Maximize, Minus, Plus } from "@splayflo/uikit/icons";
import { ControlButton } from "@xyflow/react";
import { type AriaLabelConfig, defaultAriaLabelConfig } from "@xyflow/system";
import type { ReactNode } from "react";

export function FlowCameraButtons({
  labels = defaultAriaLabelConfig,
  zoomIn,
  zoomOut,
  fit,
  icons = { fit: <Maximize />, zoomIn: <Plus />, zoomOut: <Minus /> },
  disabled = false,
  minZoomReached = false,
  maxZoomReached = false,
}: {
  labels?: AriaLabelConfig;
  zoomIn: () => void;
  zoomOut: () => void;
  fit: () => void;
  icons?: { fit: ReactNode; zoomIn: ReactNode; zoomOut: ReactNode };
  disabled?: boolean;
  minZoomReached?: boolean;
  maxZoomReached?: boolean;
}) {
  return (
    <>
      <ControlButton
        aria-label={labels["controls.zoomIn.ariaLabel"]}
        className="react-flow__controls-zoomin"
        disabled={disabled || maxZoomReached}
        onClick={zoomIn}
        title={labels["controls.zoomIn.ariaLabel"]}
      >
        {icons.zoomIn}
      </ControlButton>
      <ControlButton
        aria-label={labels["controls.zoomOut.ariaLabel"]}
        className="react-flow__controls-zoomout"
        disabled={disabled || minZoomReached}
        onClick={zoomOut}
        title={labels["controls.zoomOut.ariaLabel"]}
      >
        {icons.zoomOut}
      </ControlButton>
      <ControlButton
        aria-label={labels["controls.fitView.ariaLabel"]}
        className="react-flow__controls-fitview"
        disabled={disabled}
        onClick={fit}
        title={labels["controls.fitView.ariaLabel"]}
      >
        {icons.fit}
      </ControlButton>
    </>
  );
}
