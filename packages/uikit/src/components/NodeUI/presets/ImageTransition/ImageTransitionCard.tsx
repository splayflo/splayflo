import { AnimatePresence } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/Button";
import { ExpandBlock } from "@/components/ExpandBlock";
import {
  Node,
  type NodeNamingProps,
  type NodeRowFaninInput,
  type NodeState,
} from "@/components/NodeUI/Node";
import { Download } from "@/icons";
import type { ImageTransitionEditorProps } from "./ImageTransitionEditor";
import {
  type ImageTransitionHistory,
  ImageTransitionOverlay,
} from "./ImageTransitionOverlay";
import { ImageTransitionView } from "./ImageTransitionView";

export type ImageTransitionCardProps = ImageTransitionEditorProps & {
  inputHandle: string;
  videoHandle: string;
  startHandle: string;
  endHandle: string;
  rows: readonly NodeRowFaninInput[];
  onReorder?: (from: number, to: number) => void;
  onDetach?: (id: string) => void;
  naming?: NodeNamingProps;
  headerActions?: ReactNode;
  lifted?: boolean;
  state: NodeState;
  problem: string | null;
  description: string;
  outputs?: readonly string[];
  canRender: boolean;
  rendering: boolean;
  onRender: () => void;
  onStop: () => void;
  onDownload?: () => void;
  onReset?: () => void;
  readOnly?: boolean;
  history?: ImageTransitionHistory;
};

export function ImageTransitionCard(props: ImageTransitionCardProps) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (props.readOnly) {
      setOpen(false);
    }
  }, [props.readOnly]);
  const actions = (
    <Button
      disabled={!(props.canRender || props.rendering) || props.readOnly}
      onClick={props.rendering ? props.onStop : props.onRender}
      size="xs"
    >
      {props.rendering ? "Stop rendering" : "Render MP4"}
    </Button>
  );
  const connected = (handle: string) =>
    props.outputs?.includes(handle) ?? false;
  return (
    <Node className="w-[380px]" lifted={props.lifted} state={props.state}>
      <Node.Header>
        <Node.Status
          hint="Move through a sequence of images with framing and shader transitions."
          label=""
        />
        {props.naming ? (
          <Node.Title {...props.naming} />
        ) : (
          <Node.Title>Image Transition</Node.Title>
        )}
        <Node.HeaderActions>{props.headerActions}</Node.HeaderActions>
      </Node.Header>
      <Node.Section>
        <Node.Row
          binding="fanin"
          emptyHint="Connect the images in your sequence"
          faninInputs={props.rows}
          faninLocked={props.readOnly}
          faninSummary={
            props.rows.length ? `${props.rows.length} images` : undefined
          }
          handleId={props.inputHandle}
          label="Images"
          onFaninDetach={props.readOnly ? undefined : props.onDetach}
          onFaninReorder={props.readOnly ? undefined : props.onReorder}
          required
          shape="diamond"
          socketState={props.rows.length ? "wired" : "idle"}
          subtype="raster"
          wiredCount={props.rows.length}
        />
      </Node.Section>
      <Node.Section>
        <ImageTransitionView
          scene={props.value}
          sized={false}
          sources={props.sources}
          time={0}
        />
        <Button
          disabled={props.sources.length === 0 || props.readOnly}
          onClick={() => setOpen(true)}
          size="xs"
          variant="outline"
        >
          Open sequence editor
        </Button>
      </Node.Section>
      <AnimatePresence initial={false}>
        {props.problem && (
          <ExpandBlock key="problem">
            <Node.Section className="pt-0">
              <div>
                <Node.StatusPanel
                  role="status"
                  tone={props.state === "error" ? "danger" : "warning"}
                >
                  {props.problem}
                </Node.StatusPanel>
                <AnimatePresence initial={false}>
                  {props.onReset && (
                    <ExpandBlock key="reset">
                      <div className="pt-3.5">
                        <Button
                          onClick={props.onReset}
                          size="xs"
                          variant="outline"
                        >
                          Reset sequence
                        </Button>
                      </div>
                    </ExpandBlock>
                  )}
                </AnimatePresence>
              </div>
            </Node.Section>
          </ExpandBlock>
        )}
      </AnimatePresence>
      <Node.Section>
        <div className="flex flex-col gap-3">
          <Node.OutputRow
            handleId={props.videoHandle}
            label="Video"
            shape="diamond"
            socketState={connected(props.videoHandle) ? "wired" : "idle"}
            subtype="video"
          />
          <p className="text-meta text-muted-foreground">{props.description}</p>
        </div>
        <Node.OutputRow
          handleId={props.startHandle}
          label="Start frame"
          shape="diamond"
          socketState={connected(props.startHandle) ? "wired" : "idle"}
          subtype="raster"
        />
        <Node.OutputRow
          handleId={props.endHandle}
          label="End frame"
          shape="diamond"
          socketState={connected(props.endHandle) ? "wired" : "idle"}
          subtype="raster"
        />
      </Node.Section>
      <Node.RunFooter
        canRun={props.canRender && !props.readOnly}
        isRunning={props.rendering}
        leading={
          <Node.Action
            aria-label="Download last rendered MP4"
            disabled={!props.onDownload || props.readOnly}
            onClick={props.onDownload}
            shape="icon"
          >
            <Download aria-hidden />
          </Node.Action>
        }
        onRun={props.onRender}
        onStop={props.onStop}
        runLabel="Render"
        runningLabel="Rendering…"
      />
      <AnimatePresence>
        {open && !props.readOnly && (
          <ImageTransitionOverlay
            actions={actions}
            history={props.history}
            key="editor"
            onChange={props.onChange}
            onClose={() => setOpen(false)}
            onRemoveSource={props.onRemoveSource}
            sources={props.sources}
            value={props.value}
          />
        )}
      </AnimatePresence>
    </Node>
  );
}
