import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  ExpandBlock,
  Input,
  Node,
  type NodeState,
  Switch,
} from "@splayflo/uikit";
import { ChevronDown } from "@splayflo/uikit/icons";
import { AnimatePresence, useIsPresent } from "motion/react";
import { type ReactNode, useId, useState } from "react";
import { GenerationStatusRow } from "@/nodes/llm/generation/GenerationStatusRow";
import { ModelRefreshAction } from "@/nodes/llm/ModelRefreshAction";
import type { VideoObserverNotice } from "@/nodes/llm/useMediaJobBatch/useMediaJobBatch";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { socketStateForRow } from "@/utils/socketStateForRow";
import {
  SEGMENT_IMAGE_CUTOUT,
  SEGMENT_IMAGE_IN,
  SEGMENT_IMAGE_MASK,
} from "./constants";

type Props = {
  title: ReactNode;
  headerActions: ReactNode;
  lifted: boolean;
  nodeState: NodeState;
  stateLabel: string;
  sourceName: string | undefined;
  inputWired: boolean;
  maskWired: boolean;
  cutoutWired: boolean;
  object: string;
  onObjectChange: (value: string) => void;
  onObjectCommit: () => void;
  disabled: boolean;
  status: string | null;
  modelUnavailable?: boolean;
  generationStatus: string | null;
  onAcknowledge: (() => void) | undefined;
  observers: readonly VideoObserverNotice[];
  onAction: (
    jobId: string,
    action: "check" | "dismiss" | "retry-result"
  ) => void;
  running: boolean;
  canRun: boolean;
  footerLeading: ReactNode;
  onRun: () => void;
  onStop: (() => void) | undefined;
};

function MaskSettings() {
  const present = useIsPresent();
  return (
    <ExpandBlock>
      <Node.Section
        aria-hidden={!present}
        className="flex items-center justify-between gap-3 pt-0"
        inert={!present}
      >
        <span className="text-sm">Multiple masks</span>
        <Switch aria-label="Multiple masks" checked={false} disabled />
      </Node.Section>
    </ExpandBlock>
  );
}

export function SegmentImageCard(props: Props) {
  const objectId = useId();
  const [settingsOpen, setSettingsOpen] = useState(false);
  return (
    <Node className="w-[320px]" lifted={props.lifted} state={props.nodeState}>
      <Node.Header>
        <Node.Status label={props.stateLabel} />
        {props.title}
        <Node.HeaderActions>{props.headerActions}</Node.HeaderActions>
      </Node.Header>
      <Node.Section>
        <Node.Row
          {...DATATYPE_SOCKETS.image}
          binding="wired"
          handleId={SEGMENT_IMAGE_IN}
          label="Image"
          required
          socketState={socketStateForRow({
            isRunning: props.running,
            isWired: props.inputWired,
          })}
          wiredValue={props.sourceName}
        />
      </Node.Section>
      <Node.Section className="nodrag nopan space-y-1.5">
        <label className="text-section uppercase" htmlFor={objectId}>
          Object
        </label>
        <Input
          disabled={props.disabled}
          id={objectId}
          onBlur={props.onObjectCommit}
          onChange={(event) => props.onObjectChange(event.target.value)}
          value={props.object}
        />
      </Node.Section>
      <Collapsible onOpenChange={setSettingsOpen} open={settingsOpen}>
        <Node.Section className="nodrag nopan">
          <CollapsibleTrigger className="flex items-center gap-1.5 text-section uppercase">
            Settings
            <ChevronDown aria-hidden className="size-3 text-muted-foreground" />
          </CollapsibleTrigger>
        </Node.Section>
        <CollapsibleContent
          className="overflow-visible data-[state=closed]:block"
          forceMount
        >
          <AnimatePresence initial={false}>
            {settingsOpen ? <MaskSettings key="settings" /> : null}
          </AnimatePresence>
        </CollapsibleContent>
      </Collapsible>
      <AnimatePresence initial={false}>
        {props.status === null ? null : (
          <ExpandBlock key="problem">
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="muted">
                {props.status}
                <ModelRefreshAction
                  output="image"
                  show={Boolean(props.modelUnavailable)}
                />
              </Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        )}
        {props.observers.map((observer) => (
          <ExpandBlock key={observer.jobId}>
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="warning">
                {observer.canRetryResult
                  ? "Muse couldn’t save the mask and cutout."
                  : "This segmentation run needs attention."}
                <span className="mt-1 flex gap-2">
                  {observer.canRetryResult ? (
                    <Node.Action
                      onClick={() =>
                        props.onAction(observer.jobId, "retry-result")
                      }
                      shape="text"
                      tone="inherit"
                    >
                      Retry result
                    </Node.Action>
                  ) : null}
                  {observer.canCheckAgain ? (
                    <Node.Action
                      onClick={() => props.onAction(observer.jobId, "check")}
                      shape="text"
                      tone="inherit"
                    >
                      Check again
                    </Node.Action>
                  ) : null}
                  {observer.canDismiss ? (
                    <Node.Action
                      onClick={() => props.onAction(observer.jobId, "dismiss")}
                      shape="text"
                      tone="inherit"
                    >
                      Dismiss
                    </Node.Action>
                  ) : null}
                </span>
              </Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        ))}
      </AnimatePresence>
      <Node.Section className="space-y-2">
        <Node.OutputRow
          {...DATATYPE_SOCKETS.image}
          handleId={SEGMENT_IMAGE_MASK}
          label="Mask"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: props.maskWired,
          })}
        />
        <Node.OutputRow
          {...DATATYPE_SOCKETS.image}
          handleId={SEGMENT_IMAGE_CUTOUT}
          label="Cutout"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: props.cutoutWired,
          })}
        />
      </Node.Section>
      <GenerationStatusRow
        label={props.generationStatus}
        onAcknowledge={props.onAcknowledge}
      />
      <Node.RunFooter
        canRun={props.canRun}
        isRunning={props.running}
        leading={props.footerLeading}
        onRun={props.onRun}
        onStop={props.onStop}
        runLabel="Run"
        runningLabel="Running…"
      />
    </Node>
  );
}
