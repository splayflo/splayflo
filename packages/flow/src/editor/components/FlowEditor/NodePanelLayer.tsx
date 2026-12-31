import { useStore as useNanoStore } from "@nanostores/react";
import {
  clampDockedPanelWidth,
  dockedPanelWidth,
  instantIfReduced,
  MOTION_SPRING,
  useMotionReduced,
} from "@splayflo/uikit";
import { useReactFlow, useStore, useStoreApi } from "@xyflow/react";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import * as React from "react";
import { createPortal } from "react-dom";
import type { CanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import type { FlowRegistry } from "@/registry/types";
import { $flowOpenPanel, closeFlowPanel } from "@/stores/flowOpenPanel";
import { cn } from "@/utils/cn";
import { CURTAIN_PAN_MARGIN_PX, SHOW_CASCADE_BLOCK_MS } from "./constants";
import { curtainPanShift } from "./curtainPanShift";

/**
 * Pans the canvas, keeping the zoom, so a card that just became active clears
 * the panel (`curtainPanShift`), on the `camera` pattern alongside the slide.
 * It runs once per activation, never during a drag, and never pans back.
 */
function usePanNodeIntoView(openId: string | null, reduced: boolean) {
  const store = useStoreApi();
  const flow = useReactFlow();
  const panned = React.useRef<string | null>(null);
  React.useEffect(() => {
    // A curtain already open keeps the canvas at its narrow width.
    const alreadyNarrow = panned.current !== null;
    if (openId === null) {
      panned.current = null;
      return;
    }
    if (panned.current === openId) {
      return;
    }
    panned.current = openId;
    const state = store.getState();
    const node = state.nodeLookup.get(openId);
    if (node === undefined) {
      return;
    }
    const [x, y, zoom] = state.transform;
    const finalWidth = alreadyNarrow
      ? state.width
      : state.width - clampDockedPanelWidth(dockedPanelWidth.get());
    const left = node.internals.positionAbsolute.x * zoom + x;
    const shift = curtainPanShift({
      left,
      right: left + (node.measured.width ?? 0) * zoom,
      finalWidth,
      margin: CURTAIN_PAN_MARGIN_PX,
    });
    if (shift > 0) {
      flow
        .setViewport(
          { x: x - shift, y, zoom },
          { duration: reduced ? 0 : SHOW_CASCADE_BLOCK_MS }
        )
        .catch(() => undefined);
    }
  }, [openId, reduced, store, flow]);
}

/**
 * The `panel` pattern as a push: the host's width runs from 0 to the panel's
 * own on the `settle` spring, so the canvas narrows with it every frame. It
 * mounts at width 0 and starts on the next frame, so the panel's long first
 * mount is not part of the slide. It clips only while it moves; at rest its
 * width is `auto`, so the panel's grip still resizes it.
 */
function PushCurtain({
  reduced,
  children,
}: {
  reduced: boolean;
  children: React.ReactNode;
}) {
  const isPresent = useIsPresent();
  const [started, setStarted] = React.useState(false);
  const [atRest, setAtRest] = React.useState(false);
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => setStarted(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  // Under reduce motion it mounts where it rests: no frame at width 0.
  return (
    <motion.div
      animate={{ width: started || reduced ? "auto" : 0 }}
      className={cn("h-full", !(atRest || reduced) && "overflow-x-clip")}
      exit={{ width: 0 }}
      // The closing copy takes no press or key while it slides out.
      inert={!isPresent}
      initial={reduced ? false : { width: 0 }}
      onAnimationComplete={() => {
        if (started && isPresent) {
          setAtRest(true);
        }
      }}
      onAnimationStart={() => setAtRest(false)}
      transition={instantIfReduced(MOTION_SPRING.settle, reduced)}
    >
      {children}
    </motion.div>
  );
}

/**
 * The open node's panel (`FlowNodeSpec.panel`), portaled into the host the
 * app places beside the canvas. It renders inside the editor's providers, so
 * the panel reads the lease, React Flow, the canvas history and the canvas
 * document, but outside `<ReactFlow>`, so its React events never reach the
 * pane's handlers. Only an owner tab renders it. It closes when its node
 * leaves the store, in a tab that is not owner, and when the editor
 * unmounts.
 *
 * The curtain slides in and out (`PushCurtain`), on a close and when its
 * node is deleted alike; a switch to another node keeps the curtain and
 * remounts only the panel. A close because the tab lost the canvas is
 * instant: the presence is remounted, so no closing copy stays behind.
 */
export function NodePanelLayer({
  host,
  registry,
  writerStatus,
}: {
  host: HTMLElement | null | undefined;
  registry: FlowRegistry<Record<string, unknown>>;
  writerStatus: CanvasWriterStatus;
}) {
  const openId = useNanoStore($flowOpenPanel);
  const present = useStore(
    (state) => openId !== null && state.nodeLookup.has(openId)
  );
  const kind = useStore((state) =>
    openId === null ? undefined : state.nodeLookup.get(openId)?.type
  );
  const reduced = useMotionReduced();

  // A tab that is not owner never shows a panel, and keeps none open that
  // would appear unasked if the tab took the canvas later.
  React.useEffect(() => {
    if (openId !== null && (!present || writerStatus !== "owner")) {
      closeFlowPanel();
    }
  }, [openId, present, writerStatus]);

  React.useEffect(() => () => closeFlowPanel(), []);

  const Panel =
    kind === undefined ? undefined : registry.definitions.get(kind)?.panel;
  const shown =
    writerStatus === "owner" &&
    openId !== null &&
    present &&
    Panel !== undefined;
  // The tab lost the canvas: the curtain goes at once. A close, a switch
  // away and a deleted node slide it out.
  const presence = React.useRef({ epoch: 0, shown: false });
  if (presence.current.shown && !shown && writerStatus !== "owner") {
    presence.current.epoch += 1;
  }
  presence.current.shown = shown;
  usePanNodeIntoView(shown ? openId : null, reduced);
  if (host === null || host === undefined) {
    return null;
  }
  return createPortal(
    <AnimatePresence initial={false} key={presence.current.epoch}>
      {shown ? (
        <PushCurtain key="curtain" reduced={reduced}>
          <Panel key={openId} nodeId={openId} onClose={closeFlowPanel} />
        </PushCurtain>
      ) : null}
    </AnimatePresence>,
    host
  );
}
