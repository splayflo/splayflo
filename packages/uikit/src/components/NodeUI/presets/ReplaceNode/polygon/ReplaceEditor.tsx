import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ExpandBlock } from "@/components/ExpandBlock";
import {
  ImageComparison,
  type ImageComparisonProps,
} from "@/components/ImageComparison";
import { POP_CLOSE_TRANSITION } from "@/components/InlineExpand/constants";
import { Node } from "@/components/NodeUI/Node/Node";
import {
  NODE_SECTION_GAP_PX,
  NODE_SHELL_CONTROL_PX,
} from "@/components/NodeUI/Node/Node.tokens";
import { KEY_ESCAPE } from "@/components/NodeUI/presets/ReplaceNode/constants";
import { ReferenceThumbnail } from "@/components/NodeUI/presets/ReplaceNode/ReferenceThumbnail";
import { ReplaceAction } from "@/components/NodeUI/presets/ReplaceNode/ReplaceAction";
import { ReplaceSourcePanel } from "@/components/NodeUI/presets/ReplaceNode/ReplaceSourcePanel";
import type {
  ReferenceImage,
  Region,
  ReplaceEditorValue,
  Replacement,
  ReplaceSourceImage,
} from "@/components/NodeUI/presets/ReplaceNode/types";
import { updateReplacement } from "@/components/NodeUI/presets/ReplaceNode/updateReplacement";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/Popover";
import { SegmentedControl } from "@/components/SegmentedControl";
import { TooltipProvider } from "@/components/Tooltip";
import {
  ArrowRight,
  Plus,
  Redo2,
  ScanSearch,
  SquareDashed,
  Undo2,
  X,
} from "@/icons";
import {
  instantIfReduced,
  MOTION_EASE,
  MOTION_INSTRUCTION_HANDOFF,
  useMotionReduced,
} from "@/motion";
import { cn } from "@/utils/cn";
import { AreaPickerButton } from "./AreaPickerButton";
import { RESIZE_MODE } from "./constants";
import { InstructionBubble } from "./InstructionBubble";
import { nextSelectionTone } from "./nextSelectionTone";
import { ReplacePairRow } from "./ReplacePairRow";
import { ReplaceScene } from "./ReplaceScene";
import type { SelectionTone } from "./selectionColors";

export type ReplaceEditorProps = {
  /** Cancels transient editing immediately, even while the next source URL is pending. */
  sourceIdentity?: string;
  comparison?: {
    active: boolean;
    onActiveChange: (active: boolean) => void;
    after: { width: number; height: number };
    image: ImageComparisonProps | null;
  };
  source: ReplaceSourceImage | null;
  references: readonly ReferenceImage[];
  pairs: readonly Replacement[];
  regions: readonly Region[];
  onChange: (patch: Partial<ReplaceEditorValue>, discrete?: boolean) => void;
  history?: {
    undo: () => void;
    redo: () => void;
    canUndo: boolean;
    canRedo: boolean;
  };
  onFindObjects: () => void;
  findDisabledReason?: string;
  onRefreshModels?: () => void;
  onEditingChange?: (editing: boolean) => void;
  finding?: boolean;
  readOnly?: boolean;
};

/** The active replacement is explicit; geometry selection never changes its membership. */
export function ReplaceEditor({
  source,
  references,
  pairs,
  regions: savedRegions,
  onChange: commit,
  history,
  onFindObjects,
  findDisabledReason,
  onRefreshModels,
  onEditingChange,
  finding = false,
  readOnly = false,
  comparison,
  sourceIdentity,
}: ReplaceEditorProps) {
  const reduced = useMotionReduced();
  const comparing = comparison?.active === true;
  const [presentedAfter, setPresentedAfter] = useState<{
    width: number;
    height: number;
  } | null>(null);
  useEffect(() => {
    if (!comparing) {
      setPresentedAfter(null);
    }
  }, [comparing]);
  const acknowledgeComparison = (key: string) => {
    const image = comparison?.image;
    if (image?.pairKey !== key) {
      return;
    }
    setPresentedAfter((previous) =>
      previous?.width === image.after.width &&
      previous.height === image.after.height
        ? previous
        : { width: image.after.width, height: image.after.height }
    );
    image.onPairReady?.(key);
  };
  // Render pointer previews locally. Commit once on release; Escape drops the preview.
  const drag = useRef<Partial<ReplaceEditorValue> | null>(null);
  const [previewRegions, setPreviewRegions] = useState<Region[] | null>(null);
  const used: SelectionTone[] = savedRegions.flatMap((r) =>
    r.tone ? [r.tone] : []
  );
  const regions =
    previewRegions ??
    savedRegions.map((region) => {
      if (region.tone) {
        return region;
      }
      const tone = nextSelectionTone(used);
      used.push(tone);
      return { ...region, tone };
    });
  const onChange = (patch: Partial<ReplaceEditorValue>, discrete?: boolean) => {
    if (readOnly) {
      return;
    }
    if (drag.current) {
      drag.current = { ...drag.current, ...patch };
      if (patch.regions) {
        setPreviewRegions(patch.regions);
      }
    } else {
      commit(patch, discrete);
    }
  };
  const begin = () => {
    if (readOnly || drag.current) {
      return false;
    }
    drag.current = {};
    return true;
  };
  const end = (canceled = false) => {
    const patch = drag.current;
    drag.current = null;
    setPreviewRegions(null);
    if (!(canceled || readOnly) && patch && (patch.regions || patch.pairs)) {
      commit(patch);
    }
  };
  const [drawing, setDrawing] = useState(false);
  const [mode, setMode] = useState<"resize" | "points">("resize");
  const [zoom, setZoom] = useState<Region | null>(null);
  const [openPin, setOpenPin] = useState<string | null>(null);
  const bubbleSession = useRef(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const clearTrigger = useRef<HTMLButtonElement>(null);
  const [selectedId, updateSelectedId] = useState<string | null>(
    pairs[0]?.targetIds[0] ?? null
  );
  const setSelectedId = (id: string | null) => {
    if (id !== selectedId) {
      setMode(RESIZE_MODE);
    }
    updateSelectedId(id);
  };
  const [activePairId, setActivePairId] = useState<string | null>(null);
  const [contextPairId, setContextPairId] = useState<string | null>(
    pairs[0]?.id ?? null
  );
  const [sourceExpanded, setSourceExpanded] = useState(false);
  const [instructionsPairId, setInstructionsPairId] = useState<string | null>(
    () => pairs[0]?.id ?? null
  );
  const [switchingInstructions, setSwitchingInstructions] = useState(false);
  const [reservationPhase, setReservationPhase] = useState<
    "open" | "close" | null
  >(null);
  const [pairingHeight, setPairingHeight] = useState(0);
  const pairsLayout = useRef<HTMLDivElement>(null);
  const pairIds = JSON.stringify(pairs.map((pair) => pair.id));
  const instructionModes = JSON.stringify(
    pairs.map((pair) => [pair.id, pair.textOnly === true])
  );
  const optionalInstructionsOpen = pairs.some(
    (pair) => pair.id === instructionsPairId && !pair.textOnly
  );
  const [gesturing, setGesturing] = useState(false);
  const clearBlocked =
    readOnly || comparing || gesturing || finding || !regions.length;
  useEffect(() => {
    if (clearBlocked) {
      setConfirmClear(false);
    }
  }, [clearBlocked]);
  const activePair = pairs.find((pair) => pair.id === activePairId);
  const contextPair =
    activePair ?? pairs.find((pair) => pair.id === contextPairId) ?? pairs[0];
  const contextReference = references.find(
    (reference) => reference.id === contextPair?.referenceId
  );
  const contextName = contextPair?.textOnly
    ? "Instructions"
    : (contextReference?.name ?? "Reference");
  const contextCount = contextPair?.targetIds.length ?? 0;
  const contextAreaLabel = `${contextCount} ${contextCount === 1 ? "area" : "areas"}`;
  const selected = regions.find((region) => region.id === selectedId);
  useLayoutEffect(() => {
    const layout = pairsLayout.current;
    if (!layout) {
      return;
    }
    const entries = Array.from(
      layout.querySelectorAll<HTMLElement>("[data-pair]")
    );
    const fields = Array.from(
      layout.querySelectorAll<HTMLElement>("[data-instruction-content]")
    );
    const requiredIds = new Set(
      pairs.filter((pair) => pair.textOnly).map((pair) => pair.id)
    );
    const measure = () => {
      const scale = layout.getBoundingClientRect().width / layout.offsetWidth;
      if (!scale) {
        return;
      }
      const height = (element: HTMLElement) =>
        element.getBoundingClientRect().height / scale;
      const gap = Number.parseFloat(getComputedStyle(layout).rowGap) || 0;
      const base =
        entries.reduce((total, entry) => {
          const instruction = entry.querySelector<HTMLElement>(
            "[data-instructions]"
          );
          return (
            total + height(entry) - (instruction ? height(instruction) : 0)
          );
        }, 0) +
        gap * Math.max(0, entries.length - 1);
      let requiredHeight = 0;
      let optionalHeight = 0;
      for (const entry of entries) {
        const field = entry.querySelector<HTMLElement>(
          "[data-instruction-content]"
        );
        if (!field) {
          continue;
        }
        if (requiredIds.has(entry.dataset.pair ?? "")) {
          requiredHeight += height(field);
        } else {
          optionalHeight = Math.max(optionalHeight, height(field));
        }
      }
      setPairingHeight(
        Math.ceil(
          base +
            requiredHeight +
            (optionalInstructionsOpen ? optionalHeight : 0)
        )
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const element of [...entries, ...fields]) {
      observer.observe(element);
    }
    return () => observer.disconnect();
  }, [pairIds, instructionModes, optionalInstructionsOpen]);
  useEffect(() => onEditingChange?.(gesturing), [gesturing, onEditingChange]);
  useEffect(() => {
    if (!source || (activePairId && !activePair)) {
      setActivePairId(null);
    }
  }, [source, activePair, activePairId]);
  useEffect(() => {
    if (instructionsPairId && !pairs.some((p) => p.id === instructionsPairId)) {
      setInstructionsPairId(null);
    }
    if (selectedId && !regions.some((r) => r.id === selectedId)) {
      setSelectedId(null);
      setOpenPin(null);
      setZoom(null);
    }
  }, [instructionsPairId, pairs, selectedId, regions]);
  useEffect(() => () => onEditingChange?.(false), [onEditingChange]);
  useLayoutEffect(() => {
    // Source changes cancel only transient gestures; the surface and saved editing state stay mounted.
    drag.current = null;
    setPreviewRegions(null);
    setGesturing(false);
    setDrawing(false);
    setOpenPin(null);
    setActivePairId(null);
    setZoom(null);
    setConfirmClear(false);
    onEditingChange?.(false);
  }, [
    sourceIdentity,
    source?.src,
    source?.width,
    source?.height,
    onEditingChange,
  ]);
  useEffect(() => {
    if (comparing) {
      drag.current = null;
      setPreviewRegions(null);
      setGesturing(false);
      setDrawing(false);
      setOpenPin(null);
      setActivePairId(null);
      setConfirmClear(false);
    }
  }, [comparing]);
  useEffect(() => {
    if (readOnly) {
      setOpenPin(null);
      setDrawing(false);
      setActivePairId(null);
      setConfirmClear(false);
    }
  }, [readOnly]);
  const finish = () => {
    setActivePairId(null);
    setDrawing(false);
  };
  const showInstructions = (id: string | null) => {
    const next = id;
    if (next !== instructionsPairId) {
      const nextOptional = pairs.some(
        (pair) => pair.id === next && !pair.textOnly
      );
      setSwitchingInstructions(optionalInstructionsOpen && nextOptional);
      if (optionalInstructionsOpen !== nextOptional) {
        setReservationPhase(nextOptional ? "open" : "close");
      }
      setInstructionsPairId(next);
    }
  };
  const instructionOwner = (id: string) => {
    const owners = pairs.filter((pair) => pair.targetIds.includes(id));
    return (
      owners.find((pair) => pair.id === instructionsPairId) ??
      owners.find((pair) => pair.targetIds.length === 1) ??
      owners[0]
    );
  };
  const selectArea = (id: string | null) => {
    setSelectedId(id);
    if (id) {
      setContextPairId(instructionOwner(id)?.id ?? null);
    }
    if (zoom && id) {
      setZoom(regions.find((region) => region.id === id) ?? null);
    }
    if (openPin !== id) {
      setOpenPin(null);
    }
    if (!activePair) {
      showInstructions(id ? (instructionOwner(id)?.id ?? null) : null);
    }
  };
  const showPin = (id: string | null) => {
    if (readOnly) {
      return;
    }
    if (id) {
      bubbleSession.current += 1;
      setSelectedId(id);
    }
    setOpenPin(id);
  };
  const renderNote = (id: string, close: () => void) => {
    const index = regions.findIndex((r) => r.id === id);
    if (index < 0) {
      return null;
    }
    const owner = instructionOwner(id);
    return (
      <InstructionBubble
        active={!readOnly && openPin === id}
        key={`${bubbleSession.current}-${id}`}
        name={regions[index].name}
        note={owner?.note ?? ""}
        number={index + 1}
        onChange={(note) => {
          if (owner) {
            onChange({ pairs: updateReplacement(pairs, owner.id, { note }) });
          } else {
            const created: Replacement = {
              id: crypto.randomUUID(),
              referenceId: null,
              textOnly: true,
              targetIds: [id],
              enabled: true,
              note,
            };
            onChange({ pairs: [...pairs, created] });
          }
        }}
        onClose={close}
      />
    );
  };
  const pick = (pair: Replacement) => {
    setContextPairId(pair.id);
    setOpenPin(null);
    setDrawing(false);
    setZoom(null);
    if (activePairId === pair.id) {
      finish();
      return;
    }
    setActivePairId(pair.id);
  };
  const choose = (id: string) => {
    if (readOnly) {
      return;
    }
    if (activePair) {
      const removing = activePair.targetIds.includes(id);
      const targetIds = removing
        ? activePair.targetIds.filter((target) => target !== id)
        : [...activePair.targetIds, id];
      onChange({
        pairs: updateReplacement(pairs, activePair.id, { targetIds }),
      });
    } else {
      selectArea(id);
    }
  };
  const draw = (box: Omit<Region, "id" | "name">) => {
    if (readOnly) {
      return;
    }
    const id = crypto.randomUUID();
    let number = regions.length + 1;
    while (regions.some((region) => region.name === `Area ${number}`)) {
      number += 1;
    }
    onChange({
      regions: [
        ...regions,
        {
          id,
          name: `Area ${number}`,
          tone: nextSelectionTone(
            regions.flatMap((r) => (r.tone ? [r.tone] : []))
          ),
          ...box,
        },
      ],
      ...(activePair
        ? {
            pairs: updateReplacement(pairs, activePair.id, {
              targetIds: [...activePair.targetIds, id],
            }),
          }
        : {}),
    });
    setSelectedId(id);
    setMode("resize");
    setDrawing(false);
    setOpenPin(null);
    showInstructions(activePair?.id ?? null);
  };
  const focusSource = (target: HTMLElement) => {
    target
      .closest('[data-slot="replace-source-panel"]')
      ?.querySelector<SVGSVGElement>('svg[role="application"]')
      ?.focus({ preventScroll: true });
  };
  const closeClear = () => {
    if (clearTrigger.current) {
      focusSource(clearTrigger.current);
    }
    setConfirmClear(false);
  };
  const remove = (id: string) => {
    onChange({
      regions: regions.filter((region) => region.id !== id),
      pairs: pairs.map((pair) => ({
        ...pair,
        targetIds: pair.targetIds.filter((target) => target !== id),
      })),
    });
    setSelectedId(null);
    setOpenPin(null);
    setZoom(null);
  };
  return (
    <TooltipProvider>
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: descendant controls bubble unhandled Escape to their fieldset. */}
      <fieldset
        aria-label="Replacement editor"
        className="contents"
        data-replace-editor
        onKeyDown={(event) => {
          if (event.key === KEY_ESCAPE && !event.defaultPrevented) {
            event.preventDefault();
            if (drawing) {
              setDrawing(false);
            } else if (activePair) {
              finish();
            } else {
              finish();
              selectArea(null);
            }
          }
        }}
      >
        <Node.Section>
          <ReplaceSourcePanel
            available={comparing || undefined}
            dimensions={
              comparing ? (presentedAfter ?? comparison?.after) : undefined
            }
            header={
              <div className="contents" data-workspace-header>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {comparison ? (
                    <SegmentedControl
                      className="w-auto"
                      items={[
                        { value: "edit", label: "Edit" },
                        { value: "compare", label: "Compare" },
                      ]}
                      onValueChange={(value) => {
                        end(true);
                        setGesturing(false);
                        finish();
                        comparison.onActiveChange(value === "compare");
                      }}
                      value={comparing ? "compare" : "edit"}
                    />
                  ) : (
                    <span className="font-medium text-foreground text-xs">
                      Source image
                    </span>
                  )}
                  <div
                    aria-hidden={comparing}
                    className={cn(
                      "flex items-center gap-2",
                      comparing && "invisible"
                    )}
                    inert={comparing}
                  >
                    <fieldset
                      aria-label="Edit history"
                      className="flex items-center gap-px"
                    >
                      <ReplaceAction
                        disabled={readOnly || !history?.canUndo || gesturing}
                        label="Undo"
                        onClick={(event) => {
                          focusSource(event.currentTarget);
                          history?.undo();
                        }}
                      >
                        <Undo2 />
                      </ReplaceAction>
                      <ReplaceAction
                        disabled={readOnly || !history?.canRedo || gesturing}
                        label="Redo"
                        onClick={(event) => {
                          focusSource(event.currentTarget);
                          history?.redo();
                        }}
                      >
                        <Redo2 />
                      </ReplaceAction>
                    </fieldset>
                    <span
                      aria-hidden
                      className="h-4 border-glass-inset-border border-l"
                    />
                    <Popover
                      onOpenChange={setConfirmClear}
                      open={confirmClear && !clearBlocked}
                    >
                      <PopoverTrigger asChild ref={clearTrigger}>
                        <Node.Action
                          aria-label="Clear all areas"
                          disabled={clearBlocked}
                          shape="text"
                          title="Clear all areas from the image"
                        >
                          Clear areas
                        </Node.Action>
                      </PopoverTrigger>
                      <PopoverContent
                        align="end"
                        aria-label="Clear image areas"
                        className="grid w-64 gap-3 text-sm"
                        data-inline-expand-focus-portal
                        inert={!confirmClear || clearBlocked}
                        onCloseAutoFocus={(event) => event.preventDefault()}
                        onEscapeKeyDown={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          closeClear();
                        }}
                        onInteractOutside={(event) => {
                          if (
                            event.target instanceof Element &&
                            clearTrigger.current
                              ?.closest('[data-slot="replace-source-panel"]')
                              ?.contains(event.target)
                          ) {
                            focusSource(clearTrigger.current);
                          }
                        }}
                      >
                        <p className="font-medium">
                          Clear {regions.length}{" "}
                          {regions.length === 1 ? "area" : "areas"}?
                        </p>
                        <p className="text-muted-foreground text-xs">
                          Replacements stay with no areas assigned. Their
                          references and instructions will be kept.
                        </p>
                        <div className="flex justify-end gap-2">
                          <Node.Action
                            disabled={!confirmClear || clearBlocked}
                            onClick={closeClear}
                            shape="text"
                          >
                            Cancel
                          </Node.Action>
                          <Node.Action
                            className="bg-badge-danger-bg text-badge-danger-text"
                            disabled={!confirmClear || clearBlocked}
                            onClick={(event) => {
                              focusSource(
                                clearTrigger.current ?? event.currentTarget
                              );
                              onChange({
                                regions: [],
                                pairs: pairs.map((pair) => ({
                                  ...pair,
                                  targetIds: [],
                                })),
                              });
                              selectArea(null);
                              setDrawing(false);
                              setConfirmClear(false);
                            }}
                            shape="text"
                            tone="danger"
                          >
                            Clear {regions.length}{" "}
                            {regions.length === 1 ? "area" : "areas"}
                          </Node.Action>
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>
              </div>
            }
            onCancel={finish}
            onEscape={() => {
              if (activePair || drawing) {
                finish();
                return true;
              }
              return false;
            }}
            onExpandedChange={setSourceExpanded}
            source={source}
            toolbar={(closing, expanded) => (
              <div
                className={cn(comparing && "hidden")}
                data-toolbar
                hidden={comparing}
              >
                <motion.div
                  animate={{
                    height:
                      expanded && !closing
                        ? NODE_SHELL_CONTROL_PX + NODE_SECTION_GAP_PX
                        : 0,
                    opacity: expanded && !closing ? 1 : 0,
                  }}
                  aria-hidden={!expanded || closing}
                  className={cn(
                    (!expanded || closing) && "pointer-events-none"
                  )}
                  data-expanded-replacement={contextPair?.id ?? "unassigned"}
                  inert={!expanded || closing}
                  initial={false}
                  transition={instantIfReduced(
                    POP_CLOSE_TRANSITION,
                    reduced || !closing
                  )}
                >
                  {contextPair ? (
                    <fieldset
                      aria-label={`Areas for ${contextName}`}
                      className="flex min-h-7 items-center justify-between gap-2"
                    >
                      <div
                        className="flex min-w-0 items-center gap-2 text-xs"
                        title={`${contextAreaLabel} → ${contextName}`}
                      >
                        <span className="shrink-0 tabular-nums">
                          {contextAreaLabel}
                        </span>
                        <ArrowRight className="size-3 shrink-0 text-muted-foreground" />
                        {contextReference ? (
                          <ReferenceThumbnail reference={contextReference} />
                        ) : null}
                        <span className="min-w-0 truncate">{contextName}</span>
                      </div>
                      <AreaPickerButton
                        disabled={
                          readOnly ||
                          !expanded ||
                          closing ||
                          finding ||
                          gesturing
                        }
                        number={
                          pairs.findIndex(
                            (pair) => pair.id === contextPair.id
                          ) + 1
                        }
                        onPick={() => pick(contextPair)}
                        picking={activePairId === contextPair.id}
                      />
                    </fieldset>
                  ) : (
                    <p className="flex min-h-7 items-center text-muted-foreground text-xs">
                      No replacement selected
                    </p>
                  )}
                </motion.div>
                <div className="grid">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Node.Action
                      aria-pressed={drawing}
                      className="aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                      disabled={readOnly || !source || finding}
                      onClick={() => {
                        finish();
                        setDrawing(!drawing);
                        setOpenPin(null);
                      }}
                      shape="text"
                    >
                      {drawing ? <X /> : <SquareDashed />}
                      {drawing ? "Cancel drawing" : "Draw area"}
                    </Node.Action>
                    <Node.Action
                      aria-description={findDisabledReason}
                      disabled={
                        !source ||
                        Boolean(findDisabledReason) ||
                        finding ||
                        readOnly ||
                        gesturing ||
                        drawing
                      }
                      onClick={() => {
                        finish();
                        onFindObjects();
                      }}
                      shape="text"
                      title={
                        findDisabledReason ??
                        "Find objects across the whole image"
                      }
                    >
                      <ScanSearch className={cn(finding && "animate-pulse")} />
                      {finding ? "Finding objects…" : "Find objects in image"}
                    </Node.Action>
                  </div>
                  <AnimatePresence initial={false}>
                    {findDisabledReason ? (
                      <ExpandBlock className="pt-3" key="finder-issue">
                        <div className="grid text-muted-foreground text-xs">
                          <output>{findDisabledReason}</output>
                          <AnimatePresence initial={false}>
                            {onRefreshModels ? (
                              <ExpandBlock className="pt-3" key="refresh">
                                <Node.Action
                                  onClick={onRefreshModels}
                                  shape="text"
                                >
                                  Refresh models
                                </Node.Action>
                              </ExpandBlock>
                            ) : null}
                          </AnimatePresence>
                        </div>
                      </ExpandBlock>
                    ) : null}
                    {pairs.length || expanded || findDisabledReason ? null : (
                      <ExpandBlock className="pt-3" key="first-replacement">
                        <p className="text-muted-foreground text-xs">
                          Draw an area or find objects, then add a replacement.
                        </p>
                      </ExpandBlock>
                    )}
                    {drawing ? (
                      <ExpandBlock className="pt-3" key="drawing">
                        <p className="text-muted-foreground text-xs">
                          Drag around the area you want to edit.
                        </p>
                      </ExpandBlock>
                    ) : null}
                  </AnimatePresence>
                </div>
              </div>
            )}
          >
            {(onCancel, expanded, imageWidth) =>
              comparing ? (
                comparison?.image ? (
                  <ImageComparison
                    {...comparison.image}
                    className="[&_[data-slot=image-comparison-controls]]:order-last"
                    fit={expanded}
                    onPairReady={acknowledgeComparison}
                  />
                ) : (
                  <p className="text-muted-foreground text-xs">
                    Loading comparison
                  </p>
                )
              ) : source ? (
                <ReplaceScene
                  actionsDisabled={gesturing || finding}
                  assignmentIds={activePair?.targetIds ?? []}
                  begin={begin}
                  choosing={Boolean(activePair) && !readOnly}
                  displayWidth={imageWidth}
                  drawing={drawing}
                  finish={end}
                  key={`${sourceIdentity ?? source.src}:${source.width}:${source.height}`}
                  mode={mode}
                  noteEditor={renderNote}
                  notePreview={(id) => instructionOwner(id)?.note.trim() ?? ""}
                  onCancel={() => {
                    if (drawing) {
                      setDrawing(false);
                    } else if (activePair) {
                      finish();
                    } else if (zoom) {
                      setZoom(null);
                    } else if (selectedId) {
                      selectArea(null);
                    } else {
                      onCancel();
                    }
                  }}
                  onChoose={choose}
                  onDismissPin={(id) =>
                    setOpenPin((current) => (current === id ? null : current))
                  }
                  onDraw={draw}
                  onGestureChange={setGesturing}
                  onModeChange={(value) => {
                    finish();
                    setMode(value);
                    setOpenPin(null);
                  }}
                  onOpenPin={showPin}
                  onRemove={remove}
                  onSelect={(id) => {
                    finish();
                    selectArea(id);
                  }}
                  onSelectMarker={setSelectedId}
                  onTransform={(region) =>
                    onChange({
                      regions: regions.map((item) =>
                        item.id === region.id ? region : item
                      ),
                    })
                  }
                  onZoom={() => {
                    finish();
                    setZoom(zoom ? null : (selected ?? null));
                    setOpenPin(null);
                  }}
                  openPin={openPin}
                  readOnly={readOnly}
                  regions={regions}
                  selectedId={selectedId}
                  source={source}
                  zoom={zoom}
                />
              ) : (
                <p className="text-muted-foreground text-xs">
                  Connect a source image.
                </p>
              )
            }
          </ReplaceSourcePanel>
        </Node.Section>
        <Node.Section
          aria-hidden={sourceExpanded || comparing}
          className={cn(
            "@container transition-opacity",
            comparing && "hidden",
            sourceExpanded && "pointer-events-none opacity-0"
          )}
          hidden={comparing}
          inert={sourceExpanded || comparing}
        >
          <div className="grid">
            <motion.svg
              animate={{ height: pairingHeight }}
              aria-hidden="true"
              className="pointer-events-none invisible col-start-1 row-start-1"
              height={pairingHeight}
              initial={false}
              onAnimationComplete={() => setReservationPhase(null)}
              transition={instantIfReduced(
                {
                  duration:
                    (reservationPhase === "open"
                      ? MOTION_INSTRUCTION_HANDOFF.fadeIn
                      : MOTION_INSTRUCTION_HANDOFF.transfer) / 1000,
                  ease:
                    reservationPhase === "open"
                      ? MOTION_EASE.enter
                      : MOTION_EASE.exit,
                  ...(reservationPhase === "close"
                    ? { delay: MOTION_INSTRUCTION_HANDOFF.fadeOut / 1000 }
                    : {}),
                },
                reduced || reservationPhase === null
              )}
              width="1"
            />
            <div
              className="col-start-1 row-start-1 flex min-w-0 flex-col gap-6"
              ref={pairsLayout}
            >
              {pairs.map((pair, index) => (
                <ReplacePairRow
                  instructionsOpen={instructionsPairId === pair.id}
                  key={pair.id}
                  number={index + 1}
                  onChange={(patch) => {
                    setContextPairId(pair.id);
                    onChange({
                      pairs: updateReplacement(pairs, pair.id, patch),
                    });
                    if ("referenceId" in patch || "textOnly" in patch) {
                      finish();
                      setOpenPin(null);
                      if (patch.textOnly || instructionsPairId) {
                        showInstructions(pair.id);
                      }
                    }
                    if ("note" in patch) {
                      finish();
                    }
                    if (patch.enabled === false && activePairId === pair.id) {
                      finish();
                    }
                  }}
                  onInstructions={() => {
                    setContextPairId(pair.id);
                    finish();
                    setOpenPin(null);
                    setDrawing(false);
                    setZoom(null);
                    setSelectedId(
                      pair.targetIds.includes(selectedId ?? "")
                        ? selectedId
                        : (pair.targetIds[0] ?? null)
                    );
                    showInstructions(
                      instructionsPairId === pair.id ? null : pair.id
                    );
                  }}
                  onPick={() => pick(pair)}
                  onRemove={() => {
                    const remaining = pairs.filter(
                      (item) => item.id !== pair.id
                    );
                    onChange({
                      pairs: remaining,
                    });
                    if (activePairId === pair.id) {
                      finish();
                    }
                    if (instructionsPairId === pair.id) {
                      showInstructions(null);
                    }
                  }}
                  onTarget={(id) => {
                    setContextPairId(pair.id);
                    finish();
                    setDrawing(false);
                    setZoom(null);
                    setSelectedId(id);
                    setOpenPin(null);
                    showInstructions(pair.id);
                  }}
                  pair={pair}
                  picking={activePairId === pair.id}
                  readOnly={readOnly}
                  references={references}
                  regionNumber={(id) =>
                    regions.findIndex((region) => region.id === id) + 1
                  }
                  selectedId={selectedId}
                  source={source}
                  switchingInstructions={switchingInstructions}
                  targets={pair.targetIds.flatMap((id) =>
                    regions.filter((region) => region.id === id)
                  )}
                />
              ))}
            </div>
          </div>
          <Node.Action
            className="self-start"
            disabled={readOnly}
            onClick={() => {
              const id = crypto.randomUUID();
              setContextPairId(id);
              onChange({
                pairs: [
                  ...pairs,
                  {
                    id,
                    referenceId: null,
                    targetIds: [],
                    note: "",
                    enabled: true,
                  },
                ],
              });
            }}
            shape="text"
          >
            <Plus /> Add replacement
          </Node.Action>
        </Node.Section>
      </fieldset>
    </TooltipProvider>
  );
}
