import {
  DEFAULT_MODEL_FILTERS,
  DEFAULT_MODEL_SORT,
  type ModelFilterState,
  type ModelSortKey,
  type ModelSummary,
} from "@splayflo/models";
import { NANO_BANANA_3_UPSAMPLE_MODEL } from "@splayflo/models/contracts/models/fal/nanoBanana3";
import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  ExpandBlock,
  Input,
  instantIfReduced,
  MOTION_PATTERNS,
  MOTION_SPRING,
  ModelPicker,
  Node,
  type NodeRunFooterProps,
  type NodeState,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Slider,
  type SliderScale,
  useMotionReduced,
} from "@splayflo/uikit";
import {
  ChevronDown,
  ChevronsUpDown,
  Dices as DicesIcon,
} from "@splayflo/uikit/icons";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useIsPresent,
} from "motion/react";
import * as React from "react";
import { UnreadableHistoryPanel } from "@/editor/components/UnreadableHistoryPanel/UnreadableHistoryPanel";
import { ModelRefreshAction } from "@/nodes/llm/ModelRefreshAction";
import { randomSeed } from "@/nodes/llm/randomSeed";
import { FIELD_LABEL_CLASS } from "@/nodes/llm/settings/fieldLabelClass";
import { SegmentedField } from "@/nodes/llm/settings/SegmentedField";
import { SettingHelp } from "@/nodes/llm/settings/SettingHelp";
import { TakeOverPanel } from "@/nodes/llm/TakeOverPanel/TakeOverPanel";
import type { VideoObserverNotice } from "@/nodes/llm/useMediaJobBatch/useMediaJobBatch";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import type { ModelCatalogState } from "@/stores/modelCatalog";
import { cn } from "@/utils/cn";
import { socketStateForRow } from "@/utils/socketStateForRow";
import {
  IMAGE_UPSCALE_IN,
  IMAGE_UPSCALE_OUT,
  IMAGE_UPSCALE_SCALE_STOPS,
} from "./constants";
import type { ImageUpscaleSettings } from "./types";

type Props = {
  title: React.ReactNode;
  headerActions: React.ReactNode;
  lifted: boolean;
  nodeState: NodeState;
  headerLabel: string;
  inputWired: boolean;
  invalidConnections: readonly {
    id: string;
    source: string;
    targetHandle: string;
  }[];
  onRemoveInvalidConnection: (edgeId: string) => void;
  outputWired: boolean;
  sourceSize: { width: number; height: number } | null;
  resultSize: { width: number; height: number } | null;
  modelRef: string;
  models: readonly ModelSummary[];
  catalog: Pick<ModelCatalogState, "hosts" | "isLoading" | "isStale">;
  settings: ImageUpscaleSettings;
  disabled: boolean;
  running: boolean;
  canRun: boolean;
  status: string | null;
  modelUnavailable?: boolean;
  stopError: string | null;
  unreadableReason: string | null;
  onStartNewHistory: () => Promise<void>;
  observers: readonly VideoObserverNotice[];
  footerLeading: React.ReactNode;
  changedVersion: number | null;
  runCount: number;
  runProgress: NodeRunFooterProps["runProgress"];
  onModelChange: (value: string) => void;
  onSettingsChange: (patch: ImageUpscaleSettings, gesture?: boolean) => void;
  onSettingsCommit: () => void;
  onReset: () => void;
  onInvalidChange: (invalid: boolean) => void;
  onRunCountChange: (count: number) => void;
  onRun: () => void;
  onStop: (() => void) | undefined;
  onTakeOver: (() => Promise<void>) | undefined;
  takeOverRunning: boolean;
  onObserverAction: (
    jobId: string,
    action: "retryResult" | "checkAgain" | "dismiss"
  ) => void;
};

function NumberField(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  resetVersion: number;
  disabled: boolean;
  unit?: string;
  scale: SliderScale;
  allowedValues?: readonly number[];
  help: React.ReactNode;
  children?: React.ReactNode;
  onChange: (value: number, gesture?: boolean) => void;
  onCommit: () => void;
  onInvalid: (invalid: boolean) => void;
}) {
  const inputId = React.useId();
  const [draft, setDraft] = React.useState(String(props.value));
  const dirty = React.useRef(false);
  React.useEffect(() => {
    dirty.current = false;
    setDraft(String(props.value));
  }, [props.value, props.resetVersion]);
  const valid = (text: string) => {
    const value = Number(text);
    return (
      text.trim() !== "" &&
      /^(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim()) &&
      Number.isFinite(value) &&
      value >= props.min &&
      value <= props.max &&
      !(
        props.label === "Noise scale" &&
        Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-8
      )
    );
  };
  const commit = () => {
    if (valid(draft)) {
      if (dirty.current) {
        props.onChange(Number(draft));
        dirty.current = false;
      }
      props.onInvalid(false);
    }
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-0.5">
          <label className={FIELD_LABEL_CLASS} htmlFor={inputId}>
            {props.label}
          </label>
          <SettingHelp label={props.label}>{props.help}</SettingHelp>
        </div>
        <div className="relative shrink-0 font-mono text-meta text-muted-foreground">
          <Input
            aria-invalid={!valid(draft)}
            aria-label={props.label}
            className={cn(
              "h-7 w-14 px-1.5 text-right text-meta tabular-nums",
              props.unit && "pr-4"
            )}
            disabled={props.disabled}
            id={inputId}
            inputMode="decimal"
            onBlur={commit}
            onChange={(event) => {
              dirty.current = true;
              setDraft(event.target.value);
              props.onInvalid(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commit();
                event.currentTarget.blur();
              } else if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                dirty.current = false;
                setDraft(String(props.value));
                props.onInvalid(false);
                event.currentTarget.blur();
              }
            }}
            title={draft}
            type="text"
            value={draft}
          />
          {props.unit ? (
            <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center">
              {props.unit}
            </span>
          ) : null}
        </div>
      </div>
      <Slider
        allowedValues={props.allowedValues}
        aria-label={`${props.label} slider`}
        className="[&_[data-slot=parameter-slider-scale]]:text-foreground/75 [&_[data-slot=parameter-slider-scale]]:text-meta"
        disabled={props.disabled}
        formatValue={(value) => `${value}${props.unit ?? ""}`}
        max={props.max}
        min={props.min}
        onValueChange={(values) => {
          const value = values[0];
          if (value !== undefined) {
            dirty.current = false;
            setDraft(String(value));
            props.onChange(value, true);
            props.onInvalid(false);
          }
        }}
        onValueCommit={props.onCommit}
        scale={props.scale}
        step={props.step}
        value={[props.value]}
      />
      {props.children}
      <AnimatePresence initial={false}>
        {valid(draft) ? null : (
          <ExpandBlock key="validation">
            <p className="text-badge-danger-text text-meta">
              Enter a valid {props.label.toLowerCase()}.
            </p>
          </ExpandBlock>
        )}
      </AnimatePresence>
    </div>
  );
}

function SettingsSurface({ children }: { children: React.ReactNode }) {
  const present = useIsPresent();
  return (
    <ExpandBlock reveal="whole">
      <Node.Section
        aria-hidden={!present}
        className="nodrag nopan flex flex-col gap-3 pt-0"
        inert={!present}
      >
        {children}
      </Node.Section>
    </ExpandBlock>
  );
}

function RecoveryAction({ children }: { children: React.ReactNode }) {
  const reduced = useMotionReduced();
  const present = useIsPresent();
  return (
    <motion.div
      {...MOTION_PATTERNS.popover}
      aria-hidden={!present}
      inert={!present}
      initial={reduced ? false : MOTION_PATTERNS.popover.initial}
      layout={reduced ? false : "position"}
      transition={{ layout: instantIfReduced(MOTION_SPRING.settle, reduced) }}
    >
      {children}
    </motion.div>
  );
}

function InvalidConnectionRow({
  connection,
  disabled,
  onRemove,
}: {
  connection: { id: string; source: string; targetHandle: string };
  disabled: boolean;
  onRemove: (id: string) => void;
}) {
  const present = useIsPresent();
  return (
    <ExpandBlock>
      <div aria-hidden={!present} inert={!present}>
        <Node.Section className="pt-0">
          <Node.StatusPanel tone="muted">
            <div>{`From ${connection.source} to unknown input ${connection.targetHandle}`}</div>
            <Node.Action
              aria-label={`Remove invalid connection from ${connection.source} to ${connection.targetHandle}`}
              disabled={disabled}
              onClick={() => onRemove(connection.id)}
              shape="text"
              tone="inherit"
            >
              Remove
            </Node.Action>
          </Node.StatusPanel>
        </Node.Section>
      </div>
    </ExpandBlock>
  );
}

export function ImageUpscaleCard(props: Props) {
  const reduced = useMotionReduced();
  const tierUpscale = props.modelRef === NANO_BANANA_3_UPSAMPLE_MODEL;
  const jpeg = tierUpscale ? "jpeg" : "jpg";
  const [open, setOpen] = React.useState(true);
  const [modelOpen, setModelOpen] = React.useState(false);
  const [modelFilters, setModelFilters] = React.useState<ModelFilterState>(
    DEFAULT_MODEL_FILTERS
  );
  const [modelSort, setModelSort] =
    React.useState<ModelSortKey>(DEFAULT_MODEL_SORT);
  const [invalid, setInvalid] = React.useState<readonly string[]>([]);
  const [seedDraft, setSeedDraft] = React.useState(
    props.settings.seed?.toString() ?? ""
  );
  const seedDirty = React.useRef(false);
  const [resetKey, setResetKey] = React.useState(0);
  const seedId = React.useId();
  React.useEffect(
    () => setSeedDraft(props.settings.seed?.toString() ?? ""),
    [props.settings.seed]
  );
  const report = (key: string, value: boolean) => {
    const next = value
      ? [...new Set([...invalid, key])]
      : invalid.filter((item) => item !== key);
    setInvalid(next);
    props.onInvalidChange(next.length > 0);
  };
  const factor = props.settings.upscaleFactor ?? 2;
  const noise = props.settings.noiseScale ?? 0.1;
  const validSeed =
    seedDraft === "" ||
    (/^\d+$/.test(seedDraft) && Number.isSafeInteger(Number(seedDraft)));
  const commitSeed = () => {
    if (validSeed) {
      if (seedDirty.current) {
        props.onSettingsChange({
          seed: seedDraft === "" ? undefined : Number(seedDraft),
        });
        seedDirty.current = false;
      }
      report("seed", false);
    }
  };
  return (
    <Node className="w-80" lifted={props.lifted} state={props.nodeState}>
      <Node.Header>
        <Node.Status label={props.headerLabel} />
        {props.title}
        <Node.HeaderActions>{props.headerActions}</Node.HeaderActions>
      </Node.Header>
      <Node.Section className="nodrag nopan flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <span className={FIELD_LABEL_CLASS}>Model</span>
          <span className="text-meta text-muted-foreground">
            {props.models.find((model) => model.id === props.modelRef)?.name ??
              "Unavailable"}
          </span>
        </div>
        <Popover onOpenChange={setModelOpen} open={modelOpen}>
          <PopoverTrigger asChild>
            <button
              aria-label="Model"
              className="flex h-(--node-row-line) w-full items-center justify-between gap-2 rounded-field border border-input px-3 font-mono text-xs"
              disabled={props.disabled}
              title={props.modelRef}
              type="button"
            >
              <span className="truncate">{props.modelRef}</span>
              <ChevronsUpDown className="size-4 shrink-0 opacity-60" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-[min(420px,calc(100vw-1rem))] p-0"
            collisionPadding={8}
          >
            <ModelPicker
              allowedModalities={["image"]}
              availableHosts={props.catalog.hosts}
              filters={modelFilters}
              isLoading={props.catalog.isLoading}
              isStale={props.catalog.isStale}
              models={props.models}
              onFiltersChange={setModelFilters}
              onSortChange={setModelSort}
              onValueChange={(value) => {
                if (value !== props.modelRef) {
                  setInvalid([]);
                  seedDirty.current = false;
                  props.onInvalidChange(false);
                }
                props.onModelChange(value);
                setModelOpen(false);
              }}
              sort={modelSort}
              value={props.modelRef}
            />
          </PopoverContent>
        </Popover>
      </Node.Section>
      <Node.Section className="grid grid-cols-2 items-end gap-3.5">
        <Node.Row
          {...DATATYPE_SOCKETS.image}
          binding="wired"
          handleId={IMAGE_UPSCALE_IN}
          label="Image"
          required
          socketState={socketStateForRow({
            isRunning: props.running,
            isWired: props.inputWired,
          })}
          wiredValue={
            props.sourceSize
              ? `${props.sourceSize.width} × ${props.sourceSize.height}`
              : undefined
          }
        />
        <Node.OutputRow
          {...DATATYPE_SOCKETS.image}
          handleId={IMAGE_UPSCALE_OUT}
          label="Result"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: props.outputWired,
          })}
          typeHint={
            props.resultSize
              ? `${props.resultSize.width} × ${props.resultSize.height}`
              : undefined
          }
        />
      </Node.Section>
      <Node.Section
        aria-label="Image upscale output settings"
        className="nodrag nopan flex flex-col gap-3"
        data-slot="image-upscale-output-settings"
      >
        {tierUpscale ? (
          <SegmentedField
            disabled={props.disabled}
            exactOptions
            label="Resolution"
            onChange={(value) => {
              if (value === "2K" || value === "4K") {
                props.onSettingsChange({ resolution: value });
              }
            }}
            options={["2K", "4K"]}
            value={props.settings.resolution ?? "2K"}
          />
        ) : (
          <NumberField
            allowedValues={IMAGE_UPSCALE_SCALE_STOPS}
            disabled={props.disabled}
            help="Multiplies both width and height. A 4× upscale has 16× as many pixels. The output size below is an estimate."
            label="Scale"
            max={10}
            min={1}
            onChange={(value, gesture) =>
              props.onSettingsChange({ upscaleFactor: value }, gesture)
            }
            onCommit={props.onSettingsCommit}
            onInvalid={(value) => report("scale", value)}
            resetVersion={resetKey}
            scale={{
              mode: "major",
              marks: IMAGE_UPSCALE_SCALE_STOPS,
              reference: 2,
              formatLabel: (value) => `${value}×`,
            }}
            step={0.01}
            unit="×"
            value={factor}
          >
            <AnimatePresence initial={false}>
              {props.sourceSize ? (
                <ExpandBlock key="estimate">
                  <p className="flex items-baseline justify-between gap-2 text-meta text-muted-foreground">
                    <span>Next run estimate</span>
                    <span className="tabular-nums">
                      {Math.round(props.sourceSize.width * factor)} ×{" "}
                      {Math.round(props.sourceSize.height * factor)} px
                    </span>
                  </p>
                </ExpandBlock>
              ) : null}
            </AnimatePresence>
          </NumberField>
        )}
      </Node.Section>
      <Collapsible
        onOpenChange={(next) => {
          if (next || invalid.every((field) => field === "scale")) {
            setOpen(next);
          }
        }}
        open={open}
      >
        <Node.Section className="nodrag nopan pb-2.5">
          <div className="flex items-center justify-between gap-3">
            <CollapsibleTrigger className="flex items-center gap-1.5 text-section uppercase">
              Settings
              <ChevronDown
                className={cn(
                  "size-3 text-muted-foreground transition-transform",
                  open && "rotate-180"
                )}
              />
            </CollapsibleTrigger>
            <Node.Action
              aria-label="Reset upscale settings"
              className="border-input"
              disabled={props.disabled}
              onClick={() => {
                setInvalid([]);
                seedDirty.current = false;
                setSeedDraft("");
                setResetKey((value) => value + 1);
                props.onInvalidChange(false);
                props.onReset();
              }}
              shape="text"
            >
              Reset
            </Node.Action>
          </div>
        </Node.Section>
        <CollapsibleContent
          className="overflow-visible data-[state=closed]:block"
          forceMount
        >
          <AnimatePresence initial={false}>
            {open ? (
              <SettingsSurface key="settings">
                {tierUpscale ? null : (
                  <NumberField
                    disabled={props.disabled}
                    help={
                      <>
                        <p>
                          Controls restoration noise. Start at 0.1 and keep the
                          seed fixed when comparing values.
                        </p>
                        <p>
                          SeedVR2 on fal: $0.001/MP, with no separate noise
                          charge listed (November 17, 2026).
                        </p>
                      </>
                    }
                    label="Noise scale"
                    max={1}
                    min={0}
                    onChange={(value, gesture) =>
                      props.onSettingsChange({ noiseScale: value }, gesture)
                    }
                    onCommit={props.onSettingsCommit}
                    onInvalid={(value) => report("noise", value)}
                    resetVersion={resetKey}
                    scale={{
                      mode: "major",
                      marks: [0, 0.25, 0.5, 0.75, 1],
                      reference: 0.1,
                    }}
                    step={0.001}
                    value={noise}
                  />
                )}
                <SegmentedField
                  disabled={props.disabled}
                  exactOptions
                  label="Format"
                  onChange={(value) => {
                    if (value === "webp" || value === "png" || value === jpeg) {
                      props.onSettingsChange({ outputFormat: value });
                    }
                  }}
                  optionLabel={(value) =>
                    value === jpeg ? "JPEG" : value === "png" ? "PNG" : "WebP"
                  }
                  options={["webp", "png", jpeg]}
                  value={props.settings.outputFormat ?? "webp"}
                />
                {tierUpscale ? null : (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-0.5">
                        <label className={FIELD_LABEL_CLASS} htmlFor={seedId}>
                          Seed
                        </label>
                        <SettingHelp label="Seed">
                          Leave empty for Auto: a new seed each run. Enter a
                          number to reuse it. The dice picks a new fixed seed.
                        </SettingHelp>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Input
                          aria-invalid={!validSeed}
                          aria-label="Seed"
                          className="h-7 w-20 border-input px-1.5 text-right text-meta tabular-nums"
                          disabled={props.disabled}
                          id={seedId}
                          inputMode="numeric"
                          onBlur={commitSeed}
                          onChange={(event) => {
                            seedDirty.current = true;
                            setSeedDraft(event.target.value);
                            report("seed", true);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              commitSeed();
                              event.currentTarget.blur();
                            } else if (event.key === "Escape") {
                              event.preventDefault();
                              event.stopPropagation();
                              seedDirty.current = false;
                              setSeedDraft(
                                props.settings.seed?.toString() ?? ""
                              );
                              report("seed", false);
                              event.currentTarget.blur();
                            }
                          }}
                          placeholder="Auto"
                          title={
                            seedDraft ||
                            "Leave empty for a new seed each run; enter a seed to reuse it."
                          }
                          type="text"
                          value={seedDraft}
                        />
                        <Button
                          aria-label="Roll new seed"
                          className="h-7 w-7 p-0"
                          disabled={props.disabled}
                          onClick={() => {
                            const seed = randomSeed();
                            seedDirty.current = false;
                            setSeedDraft(String(seed));
                            report("seed", false);
                            props.onSettingsChange({ seed });
                          }}
                          size="xs"
                          variant="outline"
                        >
                          <DicesIcon aria-hidden className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                    <AnimatePresence initial={false}>
                      {validSeed ? null : (
                        <ExpandBlock key="seed-validation">
                          <p className="text-badge-danger-text text-meta">
                            Enter a nonnegative safe integer or leave Seed empty
                            for Auto.
                          </p>
                        </ExpandBlock>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </SettingsSurface>
            ) : null}
          </AnimatePresence>
        </CollapsibleContent>
      </Collapsible>
      <AnimatePresence initial={false}>
        {props.status ? (
          <ExpandBlock key="status">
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
        ) : null}
      </AnimatePresence>
      {reduced ? (
        props.invalidConnections.map((connection) => (
          <InvalidConnectionRow
            connection={connection}
            disabled={props.disabled}
            key={connection.id}
            onRemove={props.onRemoveInvalidConnection}
          />
        ))
      ) : (
        <AnimatePresence initial={false}>
          {props.invalidConnections.map((connection) => (
            <InvalidConnectionRow
              connection={connection}
              disabled={props.disabled}
              key={connection.id}
              onRemove={props.onRemoveInvalidConnection}
            />
          ))}
        </AnimatePresence>
      )}
      <AnimatePresence initial={false}>
        {props.stopError ? (
          <ExpandBlock key="stop-error">
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="danger">
                {props.stopError}
              </Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {props.unreadableReason ? (
          <ExpandBlock key="unreadable">
            <Node.Section className="pt-0">
              <UnreadableHistoryPanel
                onStartNew={props.onStartNewHistory}
                reason={props.unreadableReason}
              />
            </Node.Section>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {props.onTakeOver ? (
          <ExpandBlock key="takeover">
            <Node.Section className="pt-0">
              <TakeOverPanel
                onTakeOver={props.onTakeOver}
                running={props.takeOverRunning}
              />
            </Node.Section>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {props.observers.map((observer) => (
          <ExpandBlock key={observer.jobId}>
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="warning">
                {`Image job ${observer.issue.replaceAll("_", " ")}`}
                <LayoutGroup>
                  <div className="mt-1 flex gap-2">
                    <AnimatePresence initial={false}>
                      {observer.canRetryResult ? (
                        <RecoveryAction key="retry">
                          <Node.Action
                            onClick={() =>
                              props.onObserverAction(
                                observer.jobId,
                                "retryResult"
                              )
                            }
                            shape="text"
                            tone="inherit"
                          >
                            Retry result
                          </Node.Action>
                        </RecoveryAction>
                      ) : null}
                    </AnimatePresence>
                    <AnimatePresence initial={false}>
                      {observer.canCheckAgain ? (
                        <RecoveryAction key="check">
                          <Node.Action
                            onClick={() =>
                              props.onObserverAction(
                                observer.jobId,
                                "checkAgain"
                              )
                            }
                            shape="text"
                            tone="inherit"
                          >
                            Check again
                          </Node.Action>
                        </RecoveryAction>
                      ) : null}
                    </AnimatePresence>
                    <AnimatePresence initial={false}>
                      {observer.canDismiss ? (
                        <RecoveryAction key="dismiss">
                          <Node.Action
                            onClick={() =>
                              props.onObserverAction(observer.jobId, "dismiss")
                            }
                            shape="text"
                            tone="inherit"
                          >
                            Dismiss
                          </Node.Action>
                        </RecoveryAction>
                      ) : null}
                    </AnimatePresence>
                  </div>
                </LayoutGroup>
              </Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        ))}
      </AnimatePresence>
      <Node.RunFooter
        canRun={props.canRun && invalid.length === 0}
        isRunning={props.running}
        leading={
          <div className="flex min-w-0 items-center gap-1.5">
            {props.footerLeading}
            <motion.span
              animate={{ opacity: props.changedVersion === null ? 0 : 1 }}
              aria-hidden={props.changedVersion === null}
              className="inline-block w-10 text-meta text-muted-foreground"
              data-slot="upscale-version-state"
              initial={false}
              title={
                props.changedVersion === null
                  ? undefined
                  : `Inputs or settings differ from v${props.changedVersion}. Run creates a new version.`
              }
              transition={instantIfReduced(MOTION_SPRING.settle, reduced)}
            >
              Edited
            </motion.span>
          </div>
        }
        onRun={props.onRun}
        onRunCountChange={props.onRunCountChange}
        onStop={props.onStop}
        runCount={props.runCount}
        runCountHint={
          props.settings.seed !== undefined && props.runCount > 1
            ? "Fixed seed — runs may be identical"
            : undefined
        }
        runCountMax={8}
        runCountMin={1}
        runProgress={props.runProgress}
      />
    </Node>
  );
}
