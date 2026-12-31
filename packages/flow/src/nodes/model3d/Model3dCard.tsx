import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  ExpandBlock,
  Model3dSettings,
  type Model3dSettingsValues,
  Node,
  type NodeState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@splayflo/uikit";
import { Download } from "@splayflo/uikit/icons";
import { AnimatePresence } from "motion/react";
import type * as React from "react";
import { ModelRefreshAction } from "@/nodes/llm/ModelRefreshAction";
import { FIELD_LABEL_CLASS } from "@/nodes/llm/settings/fieldLabelClass";
import { TakeOverPanel } from "@/nodes/llm/TakeOverPanel/TakeOverPanel";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { socketStateForRow } from "@/utils/socketStateForRow";
import {
  MODEL3D_MESSAGES,
  MODEL3D_MODEL_REFS,
  MODEL3D_PROMPT_IN,
} from "./constants";
import {
  Model3dIssueBadge,
  type Model3dIssueBadgeProps,
} from "./Model3dIssueBadge";
import type { Model3dModelRef } from "./types";

export type Model3dCardProps = Model3dIssueBadgeProps & {
  title: React.ReactNode;
  headerActions: React.ReactNode;
  lifted: boolean;
  nodeState: NodeState;
  headerLabel: string;
  inHandle: string;
  outHandle: string;
  inputWired: boolean;
  outputWired: boolean;
  running: boolean;
  sourceSummary: string | null;
  /** SAM and a picture under its floor: a notice under the input row; Run stays on. */
  smallPictureNotice: string | null;
  modelRef: Model3dModelRef;
  unlistedModel?: string;
  modelUnavailable?: boolean;
  meshyAvailable: boolean;
  onModelChange: (modelRef: Model3dModelRef) => void;
  settings: Model3dSettingsValues;
  /** Null when unwired, empty while the upstream value is unavailable. */
  wiredObject: string | null;
  settingsNotices: readonly string[];
  onSettingsChange: (
    patch: Partial<Model3dSettingsValues>,
    label: string
  ) => void;
  controlsDisabled: boolean;
  cost: string | null;
  setupProblem: string | null;
  canRun: boolean;
  onRun: () => void;
  onStop: (() => void) | undefined;
  onTakeOver: (() => Promise<void>) | undefined;
  takeOverRunning: boolean;
  footerLeading: React.ReactNode;
  generationStatus?: string | null;
  /** The selected version's file, when there is one. */
  download: { label: string; onSelect: () => void } | null;
};

const MODEL_ROWS = [
  { value: MODEL3D_MODEL_REFS.sam, label: MODEL3D_MESSAGES.samPickerRow },
  { value: MODEL3D_MODEL_REFS.tripo, label: MODEL3D_MESSAGES.tripoPickerRow },
  { value: MODEL3D_MODEL_REFS.meshy, label: MODEL3D_MESSAGES.meshyPickerRow },
] satisfies readonly { value: Model3dModelRef; label: string }[];

export function Model3dCard(props: Model3dCardProps) {
  const showGenerationStatus =
    props.generationStatus != null &&
    (props.running || props.footerLeading == null);
  return (
    <Node className="w-[378px]" lifted={props.lifted} state={props.nodeState}>
      <Node.Header>
        <Node.Status label={props.headerLabel} />
        {props.title}
        <Node.HeaderActions>
          {props.download === null ? null : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Node.Action aria-label="Download" shape="icon">
                  <Download aria-hidden />
                </Node.Action>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={props.download.onSelect}>
                  {props.download.label}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {props.headerActions}
        </Node.HeaderActions>
      </Node.Header>

      <Node.Section>
        <Node.Row
          {...DATATYPE_SOCKETS.image}
          binding="wired"
          handleId={props.inHandle}
          label={MODEL3D_MESSAGES.pictureSocket}
          required
          socketState={socketStateForRow({
            isRunning: props.running,
            isWired: props.inputWired,
          })}
          wiredValue={props.sourceSummary ?? undefined}
        />
      </Node.Section>

      <AnimatePresence initial={false}>
        {props.smallPictureNotice === null ? null : (
          <ExpandBlock key="small-picture">
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="warning">
                {props.smallPictureNotice}
              </Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        )}
      </AnimatePresence>

      <Node.Section className="nodrag nopan flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <span className={FIELD_LABEL_CLASS}>Model</span>
          <Select
            disabled={props.controlsDisabled}
            onValueChange={(next) => {
              const chosen = MODEL_ROWS.find((row) => row.value === next);
              if (chosen !== undefined) {
                props.onModelChange(chosen.value);
              }
            }}
            value={props.unlistedModel ?? props.modelRef}
          >
            <SelectTrigger aria-label="Model" size="xs">
              <SelectValue>{props.unlistedModel}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {MODEL_ROWS.filter(
                ({ value }) =>
                  value !== MODEL3D_MODEL_REFS.meshy ||
                  props.meshyAvailable ||
                  props.modelRef === value
              ).map((row) => (
                <SelectItem key={row.value} value={row.value}>
                  {row.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Model3dSettings
          disabled={props.controlsDisabled || Boolean(props.unlistedModel)}
          model={
            props.unlistedModel
              ? "unlisted"
              : props.modelRef === MODEL3D_MODEL_REFS.sam
                ? "sam"
                : props.modelRef === MODEL3D_MODEL_REFS.meshy
                  ? "meshy"
                  : "tripo"
          }
          notices={props.settingsNotices}
          objectSocket={{
            ...DATATYPE_SOCKETS.markdown,
            handleId: MODEL3D_PROMPT_IN,
            wired: props.wiredObject !== null,
            wiredValue: props.wiredObject || undefined,
            socketState: socketStateForRow({
              isRunning:
                props.running && props.modelRef === MODEL3D_MODEL_REFS.sam,
              isWired: props.wiredObject !== null,
            }),
          }}
          onChange={(patch) => props.onSettingsChange(patch, "Change setting")}
          values={props.settings}
        />
      </Node.Section>

      <AnimatePresence initial={false}>
        {props.cost === null ? null : (
          <ExpandBlock key="cost">
            <Node.Section className="pt-0">
              <p className="text-meta text-muted-foreground tabular-nums">
                {props.cost}
              </p>
            </Node.Section>
          </ExpandBlock>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {props.setupProblem === null ? null : (
          <ExpandBlock key="status">
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="danger">
                {props.setupProblem}
                <ModelRefreshAction
                  output="model"
                  show={Boolean(props.modelUnavailable)}
                />
              </Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {props.onTakeOver === undefined ? null : (
          <ExpandBlock key="take-over">
            <Node.Section className="pt-0">
              <TakeOverPanel
                onTakeOver={props.onTakeOver}
                running={props.takeOverRunning}
              />
            </Node.Section>
          </ExpandBlock>
        )}
      </AnimatePresence>

      <Node.Section>
        <Node.OutputRow
          {...DATATYPE_SOCKETS.model3d}
          handleId={props.outHandle}
          label={MODEL3D_MESSAGES.output}
          leading={
            <Model3dIssueBadge
              actionError={props.actionError}
              generationIssue={props.generationIssue}
              observers={props.observers}
              onAcknowledgeGeneration={props.onAcknowledgeGeneration}
              onObserverAction={props.onObserverAction}
              runError={props.runError}
            />
          }
          socketState={socketStateForRow({
            isRunning: false,
            isWired: props.outputWired,
          })}
        />
      </Node.Section>

      <Node.RunFooter
        canRun={props.canRun}
        isRunning={props.running}
        leading={
          showGenerationStatus ? (
            <output className="min-w-0 text-muted-foreground text-xs/3">
              {props.generationStatus}
            </output>
          ) : (
            props.footerLeading
          )
        }
        onRun={props.onRun}
        onStop={props.onStop}
        runLabel="Run"
        runningLabel="Running…"
      />
    </Node>
  );
}
