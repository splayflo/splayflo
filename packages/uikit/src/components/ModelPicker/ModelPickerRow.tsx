import type { CapabilitySource, ModelSummary } from "@splayflo/models";
import { AnimatePresence } from "motion/react";
import { ExpandBlock } from "@/components/ExpandBlock";
import { Check } from "@/icons";
import { cn } from "@/utils/cn";
import { formatContextLength } from "./formatContextLength";
import { modelPriceLabel } from "./modelPriceLabel";

export type ModelRowState = {
  disabled: boolean;
  reason?: string;
  source?: CapabilitySource;
};

type Props = {
  model: ModelSummary;
  isSelected: boolean;
  onSelect: (id: string) => void;
  state?: ModelRowState;
};

/** A default- or docs-sourced exclusion has not been measured. */
const PROVISIONAL_SOURCES: readonly CapabilitySource[] = ["default", "docs"];

export function ModelPickerRow({ model, isSelected, onSelect, state }: Props) {
  const disabled = state?.disabled === true;
  const provisional =
    state?.source !== undefined && PROVISIONAL_SOURCES.includes(state.source);

  return (
    <button
      className={cn(
        "flex w-full items-center gap-1.5 px-3 py-2 text-left transition-colors",
        isSelected && "bg-badge-info-bg",
        !(disabled || isSelected) && "hover:bg-muted/50",
        // Not pointer-events-none: that would remove the row from the accessibility tree.
        disabled && "opacity-50"
      )}
      disabled={disabled}
      onClick={() => onSelect(model.id)}
      type="button"
    >
      <span className="w-3.5 shrink-0">
        {isSelected ? (
          <Check className="size-3.5 text-badge-info-text" />
        ) : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-foreground text-xs">
          {model.name}
        </span>
        <span className="block truncate font-mono text-meta text-muted-foreground">
          {model.id}
        </span>
        <AnimatePresence initial={false}>
          {disabled && state?.reason !== undefined ? (
            <ExpandBlock as="span" containerClassName="grid" key="reason">
              <span className="wrap-anywhere block text-meta text-muted-foreground">
                {state.reason}
                {provisional ? " — unverified" : null}
              </span>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
      </span>
      <span className="shrink-0 text-right text-meta text-muted-foreground">
        <span className="block">
          {formatContextLength(model.contextLength)}
        </span>
        <span className="block">{modelPriceLabel(model)}</span>
      </span>
    </button>
  );
}
