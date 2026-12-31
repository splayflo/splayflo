import { Cable, Lock, LockOpen } from "@splayflo/uikit/icons";
import {
  ControlButton,
  Controls,
  Panel,
  useReactFlow,
  useStore,
  useStoreApi,
} from "@xyflow/react";
import { useLeaseReadOnly } from "@/storage/useLeaseReadOnly";
import { CanvasHistoryControls } from "./CanvasHistoryControls/CanvasHistoryControls";
import { FlowCameraButtons } from "./FlowCameraButtons";
import { FullscreenControl } from "./FullscreenControl/FullscreenControl";
import { ScissorsControl } from "./ScissorsControl/ScissorsControl";

/** `scissors` is absent while the canvas has no writer (a reader tab, or
    before the canvas loads): nothing could be cut. */
export function FlowControls({
  scissors,
  bands,
}: {
  scissors?: { on: boolean; onToggle: () => void };
  bands?: { on: boolean; onToggle: () => void };
} = {}) {
  const store = useStoreApi();
  const readOnly = useLeaseReadOnly();
  const { fitView, zoomIn, zoomOut } = useReactFlow();
  const isInteractive = useStore(
    (state) =>
      state.nodesDraggable || state.nodesConnectable || state.elementsSelectable
  );
  const minZoomReached = useStore(
    (state) => state.transform[2] <= state.minZoom
  );
  const maxZoomReached = useStore(
    (state) => state.transform[2] >= state.maxZoom
  );
  const ariaLabelConfig = useStore((state) => state.ariaLabelConfig);

  const toggleInteractivity = () => {
    store.setState({
      elementsSelectable: !isInteractive,
      nodesConnectable: !isInteractive,
      nodesDraggable: !isInteractive,
    });
  };

  return (
    <Panel className="flow-chrome-stack" position="bottom-left">
      {bands ? (
        <div className="react-flow__controls flow-tool-controls">
          <ControlButton
            aria-label="Band wires"
            aria-pressed={bands.on}
            className="transition-colors"
            onClick={bands.onToggle}
            title="Band wires (B) — drag across wires; Escape stops"
          >
            <Cable />
          </ControlButton>
        </div>
      ) : null}
      {scissors ? (
        <ScissorsControl on={scissors.on} onToggle={scissors.onToggle} />
      ) : null}
      <CanvasHistoryControls />
      <Controls
        aria-label={ariaLabelConfig["controls.ariaLabel"]}
        showFitView={false}
        showInteractive={false}
        showZoom={false}
      >
        <FlowCameraButtons
          fit={() => fitView()}
          labels={ariaLabelConfig}
          maxZoomReached={maxZoomReached}
          minZoomReached={minZoomReached}
          zoomIn={() => zoomIn()}
          zoomOut={() => zoomOut()}
        />
        <FullscreenControl />
        {/* The lock button turns dragging, connecting and selecting back on
            in React Flow's store, so a tab that only reads the canvas has
            none (D3). */}
        {readOnly ? null : (
          <ControlButton
            aria-label={ariaLabelConfig["controls.interactive.ariaLabel"]}
            className="react-flow__controls-interactive"
            onClick={toggleInteractivity}
            title={ariaLabelConfig["controls.interactive.ariaLabel"]}
          >
            {isInteractive ? <LockOpen /> : <Lock />}
          </ControlButton>
        )}
      </Controls>
    </Panel>
  );
}
