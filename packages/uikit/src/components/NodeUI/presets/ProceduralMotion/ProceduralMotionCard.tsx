import { AnimatePresence } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { EditorOverlay } from "@/components/EditorOverlay/EditorOverlay";
import { useEditorKeyGuard } from "@/components/EditorOverlay/useEditorKeyGuard";
import { ExpandBlock } from "@/components/ExpandBlock";
import {
  Node,
  type NodeNamingProps,
  type NodeState,
} from "@/components/NodeUI/Node";
import type { MotionAudioAccess } from "./motionAudio";
import type {
  ProceduralMotionEdit,
  ProceduralMotionScene,
} from "./ProceduralMotion.types";
import { ProceduralMotionEditor } from "./ProceduralMotionEditor";
import { ProceduralMotionView } from "./ProceduralMotionView";

export type ProceduralMotionCardProps = {
  value: ProceduralMotionScene;
  audioAccess?: MotionAudioAccess;
  onChange: (value: ProceduralMotionScene, edit?: ProceduralMotionEdit) => void;
  state?: NodeState;
  rendering?: boolean;
  onRender: () => void;
  onStop?: () => void;
  description?: string;
  actions?: ReactNode;
  cardActions?: ReactNode;
  naming?: NodeNamingProps;
  headerActions?: ReactNode;
  lifted?: boolean;
  readOnly?: boolean;
  canRender?: boolean;
  outputs?: readonly string[];
  history?: {
    onKey: (event: KeyboardEvent) => boolean;
    undo: () => void;
    redo: () => void;
    canUndo: boolean;
    canRedo: boolean;
  };
};
export function ProceduralMotionCard({
  value,
  onChange,
  state = "ready",
  rendering = false,
  onRender,
  onStop,
  description = "Render to create video and image outputs",
  actions,
  naming,
  headerActions,
  lifted,
  readOnly = false,
  canRender = true,
  outputs,
  history,
  cardActions,
  audioAccess,
}: ProceduralMotionCardProps) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (readOnly) {
      setOpen(false);
    }
  }, [readOnly]);
  return (
    <Node className="w-[380px]" lifted={lifted} state={state}>
      <Node.Header>
        <Node.Status
          hint="Generate moving surfaces and ink patterns from procedural controls."
          label=""
        />
        {naming ? (
          <Node.Title {...naming} />
        ) : (
          <Node.Title>Procedural Motion</Node.Title>
        )}
        <Node.HeaderActions>{headerActions}</Node.HeaderActions>
      </Node.Header>
      <Node.Section>
        <ProceduralMotionView
          maxEdge={512}
          scene={value}
          sized={false}
          time={0}
        />
        <Button
          disabled={readOnly}
          onClick={() => setOpen(true)}
          size="xs"
          variant="outline"
        >
          Open procedural editor
        </Button>
      </Node.Section>
      <Node.Section>
        <Node.OutputRow
          handleId="procedural-motion-video"
          label="Video"
          shape="diamond"
          socketState={
            outputs?.includes("procedural-motion-video") ? "wired" : "idle"
          }
          subtype="video"
        />
        <p className="min-h-8 text-meta text-muted-foreground">{description}</p>
      </Node.Section>
      <Node.Section>
        <Node.OutputRow
          handleId="procedural-motion-start"
          label="Start frame"
          shape="diamond"
          socketState={
            outputs?.includes("procedural-motion-start") ? "wired" : "idle"
          }
          subtype="raster"
        />
        <Node.OutputRow
          handleId="procedural-motion-end"
          label="End frame"
          shape="diamond"
          socketState={
            outputs?.includes("procedural-motion-end") ? "wired" : "idle"
          }
          subtype="raster"
        />
      </Node.Section>
      <AnimatePresence initial={false}>
        {cardActions && (
          <ExpandBlock key="card-actions" reveal="whole">
            <Node.Section className="pt-0">
              <div className="flex flex-wrap gap-2">{cardActions}</div>
            </Node.Section>
          </ExpandBlock>
        )}
      </AnimatePresence>
      <Node.RunFooter
        canRun={canRender && !readOnly}
        isRunning={rendering}
        onRun={onRender}
        onStop={onStop}
        runLabel="Render"
        runningLabel="Rendering…"
      />
      <AnimatePresence>
        {open && !readOnly && (
          <ProceduralMotionOverlay
            actions={actions}
            audioAccess={audioAccess}
            history={history}
            key="editor"
            onChange={onChange}
            onClose={() => setOpen(false)}
            value={value}
          />
        )}
      </AnimatePresence>
    </Node>
  );
}

function ProceduralMotionOverlay({
  value,
  onChange,
  onClose,
  actions,
  history,
  audioAccess,
}: Pick<
  ProceduralMotionCardProps,
  "value" | "onChange" | "actions" | "history" | "audioAccess"
> & {
  onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const guard = useEditorKeyGuard({
    rootRef: root,
    slot: "procedural-motion-overlay",
    onKey: (event) => history?.onKey(event) ?? false,
  });
  useEffect(() => {
    root.current?.focus();
  }, []);
  return (
    <EditorOverlay
      dataSlot="procedural-motion-overlay"
      onClose={onClose}
      title="Procedural Motion"
    >
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: Shared fullscreen editor key guard keeps canvas keys within the editor. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: Focus boundary for the shared editor guard. */}
      <div
        className="min-h-0 flex-1 overflow-y-auto"
        onKeyDown={guard.onKeyDown}
        ref={root}
        tabIndex={-1}
      >
        <ProceduralMotionEditor
          actions={
            <>
              {history && (
                <>
                  <Button
                    disabled={!history.canUndo}
                    onClick={history.undo}
                    size="xs"
                    variant="outline"
                  >
                    Undo
                  </Button>
                  <Button
                    disabled={!history.canRedo}
                    onClick={history.redo}
                    size="xs"
                    variant="outline"
                  >
                    Redo
                  </Button>
                </>
              )}
              {actions}
            </>
          }
          audioAccess={audioAccess}
          onChange={onChange}
          value={value}
        />
      </div>
    </EditorOverlay>
  );
}
