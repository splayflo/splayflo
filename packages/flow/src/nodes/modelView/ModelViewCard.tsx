import {
  MEDIA_NODE_WIDTH_CLASS,
  MediaMetadata,
  ModelStage,
  Node,
  type NodeState,
} from "@splayflo/uikit";
import type * as React from "react";
import { OBJECT3D_MESSAGES } from "@/nodes/object3d/constants";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { MODEL_VIEW_MESSAGES } from "./constants";
import { modelFileLabel } from "./modelFileLabel";
import type { ModelRef } from "./types";
import type { ModelStageProps } from "./useModelStage";

export type ModelViewCardProps = {
  title: React.ReactNode;
  headerActions: React.ReactNode;
  lifted: boolean;
  nodeState: NodeState;
  headerLabel: string;
  file: ModelRef | null;
  /** Only Model View takes an input. Both cards offer the original file. */
  input?: { handleId: string; wired: boolean };
  modelHandle: string;
  modelWired: boolean;
  outHandle: string;
  outputWired: boolean;
  stage: ModelStageProps;
  stageContent?: React.ReactNode;
  /** Shown in the stage's place while there is no model to draw. */
  empty?: React.ReactNode;
};

/** The model's row, the stage, one View picture out. No footer: nothing here is billed or run on a press. */
export function ModelViewCard(props: ModelViewCardProps) {
  const { file, input } = props;
  const format = file ? modelFileLabel(file) : undefined;
  const modelOutput = {
    ...DATATYPE_SOCKETS.model3d,
    handleId: props.modelHandle,
    label: input ? undefined : MODEL_VIEW_MESSAGES.modelSocket,
    socketState: socketStateForRow({
      isRunning: false,
      isWired: props.modelWired,
    }),
  };
  // Leave Turn its own row-height square and gap, inside the socket seats.
  const turnSpace = "pr-12";
  return (
    <Node
      className={MEDIA_NODE_WIDTH_CLASS}
      lifted={props.lifted}
      state={props.nodeState}
    >
      <Node.Header>
        <Node.Status label={props.headerLabel} />
        {props.title}
        <Node.HeaderActions>{props.headerActions}</Node.HeaderActions>
      </Node.Header>

      <Node.Section className="relative p-0">
        {props.empty ? (
          <div className="aspect-square p-4">{props.empty}</div>
        ) : (
          (props.stageContent ?? <ModelStage {...props.stage} />)
        )}
        {/* Match the square stage, independently of warnings and retry actions below it. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 aspect-square">
          <Node.ConnectionOverlay
            active
            details={
              <MediaMetadata format={format} kind="model" meta={file ?? {}} />
            }
            edge="top"
            outputValue={file?.name ?? OBJECT3D_MESSAGES.noFile}
          >
            <Node.Row
              {...DATATYPE_SOCKETS.model3d}
              binding={input ? "wired" : "inline"}
              controlClassName={turnSpace}
              handleId={input?.handleId}
              label={MODEL_VIEW_MESSAGES.modelSocket}
              passThrough={modelOutput}
              required
              socketState={socketStateForRow({
                isRunning: false,
                isWired: input?.wired ?? false,
              })}
              wiredValue={format}
            />
          </Node.ConnectionOverlay>
          <Node.ConnectionOverlay active edge="bottom">
            <Node.OutputRow
              {...DATATYPE_SOCKETS.image}
              handleId={props.outHandle}
              label={MODEL_VIEW_MESSAGES.output}
              socketState={socketStateForRow({
                isRunning: false,
                isWired: props.outputWired,
              })}
            />
          </Node.ConnectionOverlay>
        </div>
      </Node.Section>
    </Node>
  );
}
