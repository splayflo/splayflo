import type { Edge, Node, XYPosition } from "@xyflow/react";
import { useReactFlow } from "@xyflow/react";
import * as React from "react";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { onFlowCopy } from "@/clipboard/onFlowCopy/onFlowCopy";
import type { FlowClipboardPasteState } from "@/clipboard/onFlowPaste/onFlowPaste";
import { onFlowPaste } from "@/clipboard/onFlowPaste/onFlowPaste";
import type { ImportMedia } from "@/editor/components/FlowEditor/useMediaImport/useMediaImport";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import {
  type CanvasWriterStatus,
  useFlowLeavePreparation,
} from "@/editor/FlowPersistenceContext";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import { useCanvasLease } from "@/storage/CanvasLeaseContext";

type UseFlowClipboardArgs = {
  writerStatus: CanvasWriterStatus;
  allowPaste?: boolean;
  notify?: (message: string) => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
  importMedia: ImportMedia | null;
};

export function useFlowClipboard({
  writerStatus,
  allowPaste = true,
  notify,
  containerRef,
  importMedia,
}: UseFlowClipboardArgs): void {
  const reactFlow = useReactFlow<Node, Edge>();
  const preparation = useFlowLeavePreparation();
  const registry = useFlowRegistry();
  const canvasId = useFlowCanvasId();
  const { settle } = useCanvasDoc();
  const history = useCanvasHistory();
  const lease = useCanvasLease();
  const pasteStateRef = React.useRef<FlowClipboardPasteState>({
    n: 1,
    lastFingerprint: null,
  });
  const pointerClientRef = React.useRef<XYPosition | undefined>(undefined);
  const resetPasteState = React.useCallback(() => {
    pasteStateRef.current = { n: 1, lastFingerprint: null };
  }, []);
  const setPasteState = React.useCallback((state: FlowClipboardPasteState) => {
    pasteStateRef.current = state;
  }, []);

  const onCopy = React.useCallback(
    (event: ClipboardEvent) => {
      onFlowCopy(event, {
        writerStatus,
        reactFlow,
        canvasId,
        settle,
        resetPasteState,
        notify,
      });
    },
    [canvasId, notify, reactFlow, resetPasteState, settle, writerStatus]
  );

  const onPaste = React.useCallback(
    (event: ClipboardEvent) => {
      const state = pasteStateRef.current;
      onFlowPaste(event, {
        writerStatus,
        reactFlow,
        registry,
        canvasId,
        containerRef,
        n: state.n,
        rescueDelta: state.rescueDelta,
        lastFingerprint: state.lastFingerprint,
        setPasteState,
        idFactory: () => crypto.randomUUID(),
        now: () => Date.now(),
        notify,
        importMedia: importMedia ?? undefined,
        pointerClient: pointerClientRef.current,
        record: history.record,
        histories: lease.histories,
        beginPaste: preparation?.begin,
      });
    },
    [
      canvasId,
      containerRef,
      history.record,
      importMedia,
      lease,
      notify,
      preparation,
      reactFlow,
      registry,
      setPasteState,
      writerStatus,
    ]
  );

  React.useEffect(() => {
    // Paste events have no clientX/Y; last pointer is the media-paste origin.
    const onPointerClient = (event: PointerEvent) => {
      pointerClientRef.current = { x: event.clientX, y: event.clientY };
    };
    document.addEventListener("pointermove", onPointerClient);
    document.addEventListener("pointerdown", onPointerClient);
    document.addEventListener("copy", onCopy, true);
    if (allowPaste) {
      document.addEventListener("paste", onPaste, true);
    }
    return () => {
      document.removeEventListener("pointermove", onPointerClient);
      document.removeEventListener("pointerdown", onPointerClient);
      document.removeEventListener("copy", onCopy, true);
      document.removeEventListener("paste", onPaste, true);
    };
  }, [allowPaste, onCopy, onPaste]);
}
