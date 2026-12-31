import { useId } from "react";
import { Node } from "@/components/NodeUI/Node/Node";
import { InstructionHandoff } from "@/components/NodeUI/presets/ReplaceNode/InstructionHandoff";
import { ReplaceReference } from "@/components/NodeUI/presets/ReplaceNode/ReplaceReference";
import { TargetCrop } from "@/components/NodeUI/presets/ReplaceNode/TargetCrop";
import type {
  ReferenceImage,
  Region,
  Replacement,
  ReplaceSourceImage,
} from "@/components/NodeUI/presets/ReplaceNode/types";
import { Switch } from "@/components/Switch";
import { Textarea } from "@/components/Textarea";
import { ChevronDown, ChevronUp, Trash2 } from "@/icons";
import { cn } from "@/utils/cn";
import { AreaPickerButton } from "./AreaPickerButton";
import { SELECTION_FILL_CLASS } from "./selectionColors";

export function ReplacePairRow({
  pair,
  number,
  targets,
  regionNumber,
  source,
  onTarget,
  selectedId,
  picking,
  instructionsOpen,
  switchingInstructions,
  onPick,
  onInstructions,
  onChange,
  onRemove,
  references,
  readOnly = false,
}: {
  readOnly?: boolean;
  pair: Replacement;
  number: number;
  targets: readonly Region[];
  regionNumber: (id: string) => number;
  source: ReplaceSourceImage | null;
  onTarget: (id: string) => void;
  selectedId: string | null;
  picking: boolean;
  instructionsOpen: boolean;
  switchingInstructions: boolean;
  onPick: () => void;
  onInstructions: () => void;
  onChange: (patch: Partial<Omit<Replacement, "id">>) => void;
  onRemove: () => void;
  references: readonly ReferenceImage[];
}) {
  const instructionId = useId();
  const enabledId = useId();
  const hasInstructions = pair.note.trim().length > 0;
  const showInstructions = pair.textOnly === true || instructionsOpen;
  const showInstructionExcerpt = hasInstructions && !showInstructions;
  const instructionLabel =
    instructionsOpen || hasInstructions ? "Instructions" : "Add instructions";
  const instructionAction = instructionsOpen
    ? "Hide instructions"
    : hasInstructions
      ? "Show instructions"
      : "Add instructions";
  return (
    <fieldset
      aria-label={`Replacement ${number}`}
      className="relative isolate grid p-2"
      data-pair={pair.id}
      data-picking={picking}
      disabled={readOnly}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -inset-1.5 -z-10 rounded-box border border-glass-border-strong transition-colors",
          picking || instructionsOpen ? "bg-glass-inset-bg" : "bg-transparent",
          !pair.enabled && "border-dashed"
        )}
        data-selection-frame
      />
      <div
        className="grid @max-[520px]:grid-cols-1 grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-start gap-x-6 gap-y-3.5"
        data-pair-heading
      >
        <div className="col-span-full flex min-h-7 items-center gap-2">
          <label
            className="inline-flex min-h-7 shrink-0 items-center gap-2 text-muted-foreground text-xs"
            htmlFor={enabledId}
          >
            <Switch
              aria-label={`Enable replacement ${number}`}
              checked={pair.enabled}
              disabled={readOnly}
              id={enabledId}
              onCheckedChange={(enabled) => onChange({ enabled })}
              size="sm"
            />
            {pair.enabled ? "Enabled" : "Disabled"}
          </label>
          <span aria-hidden="true" className="flex-1" />
          <Node.Action
            aria-label={`Remove replacement ${number}`}
            disabled={readOnly}
            onClick={onRemove}
            title="Remove replacement"
            tone="danger"
          >
            <Trash2 />
          </Node.Action>
        </div>
        <div className="grid min-w-0 gap-2">
          <div className="flex min-h-7 flex-wrap items-center gap-2">
            <span className="text-muted-foreground text-xs">
              Areas <span className="tabular-nums">({targets.length})</span>
            </span>
            <AreaPickerButton
              disabled={readOnly}
              number={number}
              onPick={onPick}
              picking={picking}
            />
            <output
              aria-hidden={!picking}
              aria-label="Area changes apply immediately"
              aria-live="polite"
              className={cn(
                "text-muted-foreground text-xs transition-opacity",
                !picking && "opacity-0"
              )}
              title="Area changes apply immediately"
            >
              Updates now
            </output>
          </div>
          {targets.length ? (
            <ul
              aria-label={`Target areas for replacement ${number}`}
              className="grid gap-1"
            >
              {targets.map((target) => (
                <li className="min-w-0" key={target.id}>
                  <button
                    aria-label={`Select ${target.name} in replacement ${number}`}
                    aria-pressed={selectedId === target.id}
                    className="flex min-h-8 w-full min-w-0 items-center gap-2 rounded py-1 text-left text-foreground text-sm focus-visible:-outline-offset-2"
                    disabled={readOnly}
                    onClick={() => onTarget(target.id)}
                    type="button"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "grid size-4 shrink-0 place-items-center rounded-full text-[10px] text-white tabular-nums leading-none",
                        SELECTION_FILL_CLASS[target.tone ?? "red"]
                      )}
                    >
                      {regionNumber(target.id)}
                    </span>
                    {source ? (
                      <TargetCrop region={target} source={source} />
                    ) : null}
                    <span className="min-w-0 break-words">{target.name}</span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "shrink-0 text-[10px] text-muted-foreground",
                        (selectedId !== target.id || picking) && "invisible"
                      )}
                    >
                      Editing
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">No areas assigned</p>
          )}
        </div>
        <div className="grid min-w-0 gap-2">
          <span className="flex min-h-7 items-center text-muted-foreground text-xs">
            {pair.textOnly
              ? `Apply instructions to ${targets.length} ${targets.length === 1 ? "area" : "areas"}`
              : targets.length > 1
                ? `Replace all ${targets.length} areas with`
                : "Replace with"}
          </span>
          <ReplaceReference
            number={number}
            onChange={onChange}
            references={references}
            textOnly={pair.textOnly}
            value={pair.referenceId}
          />
        </div>
        <div className="col-span-full flex min-h-7 items-center justify-between gap-2">
          <div className="grid shrink-0 items-center">
            <Node.Action
              aria-controls={instructionId}
              aria-expanded={instructionsOpen}
              aria-hidden={pair.textOnly === true}
              aria-label={`${instructionAction} for replacement ${number}`}
              className={cn(
                "col-start-1 row-start-1 justify-self-start",
                pair.textOnly && "invisible"
              )}
              disabled={readOnly || pair.textOnly === true}
              onClick={onInstructions}
              shape="text"
            >
              {instructionsOpen ? <ChevronUp /> : <ChevronDown />}
              {instructionLabel}
            </Node.Action>
            <label
              aria-hidden={!pair.textOnly}
              className={cn(
                "col-start-1 row-start-1 text-muted-foreground text-xs",
                !pair.textOnly && "invisible"
              )}
              htmlFor={instructionId}
            >
              Instructions
            </label>
          </div>
          <span
            aria-hidden={!showInstructionExcerpt}
            className={cn(
              "min-w-0 flex-1 truncate text-muted-foreground text-xs",
              !showInstructionExcerpt && "invisible"
            )}
            title={pair.note}
          >
            {pair.note}
          </span>
          <span className="shrink-0 text-muted-foreground text-xs">
            {pair.textOnly ? "Required" : "Optional"}
          </span>
        </div>
      </div>
      <InstructionHandoff
        open={showInstructions}
        switching={switchingInstructions}
      >
        <Textarea
          aria-label={`Instructions for replacement ${number}`}
          disabled={readOnly}
          id={instructionId}
          onChange={(event) => onChange({ note: event.target.value })}
          placeholder={
            pair.textOnly
              ? "Describe what to change in these areas…"
              : "Additional instructions"
          }
          required={pair.textOnly}
          rows={3}
          value={pair.note}
        />
      </InstructionHandoff>
    </fieldset>
  );
}
