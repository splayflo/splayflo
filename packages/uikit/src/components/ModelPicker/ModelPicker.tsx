import {
  DEFAULT_MODEL_FILTERS,
  filterModels,
  HOST_LABELS,
  type HostId,
  type LlmModality,
  MODEL_HOST_IDS,
  MODEL_PROVIDER_IDS,
  MODEL_SORT_KEYS,
  MODEL_SORT_LABELS,
  type ModelFilterState,
  type ModelSortKey,
  type ModelSummary,
  sortModels,
} from "@splayflo/models";
import { AnimatePresence } from "motion/react";
import * as React from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/DropdownMenu";
import { ExpandBlock } from "@/components/ExpandBlock";
import { Input } from "@/components/Input";
import { Label } from "@/components/Label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/Popover";
import { Switch } from "@/components/Switch";
import { ArrowUpDown, Check, Server } from "@/icons";
import { cn } from "@/utils/cn";
import { ModelPickerRow, type ModelRowState } from "./ModelPickerRow";

const ALL_MODALITIES: readonly LlmModality[] = [
  "text",
  "image",
  "video",
  "audio",
];

const MODALITY_LABELS: Record<LlmModality, string> = {
  text: "Text",
  image: "Image",
  video: "Video",
  audio: "Audio",
  model: "3D model",
};

function isSortKey(value: string): value is ModelSortKey {
  return MODEL_SORT_KEYS.some((key) => key === value);
}

/** Bar filters: each one only ever narrows the list when switched on. */
const TOGGLE_FILTERS: readonly {
  key: keyof Pick<
    ModelFilterState,
    "recommendedOnly" | "imageInput" | "reasoning"
  >;
  label: string;
}[] = [
  { key: "recommendedOnly", label: "Recommended models" },
  { key: "imageInput", label: "Image input" },
  { key: "reasoning", label: "Reasoning" },
];

const ICON_TRIGGER_CLASS =
  "flex size-8 shrink-0 items-center justify-center rounded-field text-muted-foreground transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 data-[state=open]:bg-muted/50";

const SOURCE_ROW_CLASS =
  "w-full justify-between gap-3 px-3 py-2 font-normal text-xs";

export type ModelPickerProps = {
  value: string;
  allowAnthropic?: boolean;
  onValueChange: (modelId: string) => void;
  models: readonly ModelSummary[];
  filters: ModelFilterState;
  onFiltersChange: (next: ModelFilterState) => void;
  sort: ModelSortKey;
  onSortChange: (next: ModelSortKey) => void;
  isLoading?: boolean;
  isStale?: boolean;
  allowedModalities?: readonly LlmModality[];
  availableHosts?: readonly HostId[];
  rowState?: (model: ModelSummary) => ModelRowState;
  className?: string;
};

export function ModelPicker({
  value,
  allowAnthropic = false,
  onValueChange,
  models,
  filters,
  onFiltersChange,
  sort,
  onSortChange,
  isLoading = false,
  isStale = false,
  allowedModalities,
  availableHosts = [],
  rowState,
  className,
}: ModelPickerProps) {
  const modalities = allowedModalities ?? ALL_MODALITIES;
  const selectableModels = React.useMemo(
    () =>
      models.filter(
        (model) =>
          allowAnthropic || model.provider !== MODEL_PROVIDER_IDS.anthropic
      ),
    [allowAnthropic, models]
  );
  const selectableHosts = availableHosts.filter(
    (host) => allowAnthropic || host !== MODEL_HOST_IDS.anthropic
  );
  const selected = selectableModels.find((model) => model.id === value);
  const [activeModality, setActiveModality] = React.useState<LlmModality>(
    selected?.outputModality ?? modalities[0] ?? "text"
  );
  const resolvedActiveModality = modalities.includes(activeModality)
    ? activeModality
    : (modalities[0] ?? "text");
  const previousValue = React.useRef(value);
  const previousModalities = React.useRef(modalities);

  React.useEffect(() => {
    const valueChanged = previousValue.current !== value;
    const modalitiesChanged = previousModalities.current !== modalities;

    setActiveModality((current) => {
      if (
        valueChanged &&
        selected?.outputModality &&
        modalities.includes(selected.outputModality)
      ) {
        return selected.outputModality;
      }
      if (modalitiesChanged && !modalities.includes(current)) {
        return modalities[0] ?? "text";
      }
      return modalities.includes(current) ? current : (modalities[0] ?? "text");
    });

    previousValue.current = value;
    previousModalities.current = modalities;
  }, [modalities, selected?.outputModality, value]);

  const counts = React.useMemo(() => {
    const result: Partial<Record<LlmModality, number>> = {};
    for (const modality of modalities) {
      result[modality] = selectableModels.filter(
        (model) => model.outputModality === modality
      ).length;
    }
    return result;
  }, [selectableModels, modalities]);

  const inModality = React.useMemo(
    () =>
      selectableModels.filter(
        (model) => model.outputModality === resolvedActiveModality
      ),
    [selectableModels, resolvedActiveModality]
  );
  const { visible, states } = React.useMemo(() => {
    const matches = filterModels(inModality, filters, value);
    const states = new Map<string, ModelRowState>();
    const disabled = new Set<string>();
    if (rowState) {
      for (const model of matches) {
        const state = rowState(model);
        states.set(model.id, state);
        if (state.disabled) {
          disabled.add(model.id);
        }
      }
    }
    return { visible: sortModels(matches, sort, disabled), states };
  }, [inModality, filters, sort, value, rowState]);

  const toggleFilter = (key: (typeof TOGGLE_FILTERS)[number]["key"]) => {
    onFiltersChange({ ...filters, [key]: !filters[key] });
  };

  const defaultHidden = DEFAULT_MODEL_FILTERS.hiddenHosts;
  const sourcesChanged =
    filters.hiddenHosts.length !== defaultHidden.length ||
    filters.hiddenHosts.some((host) => !defaultHidden.includes(host));

  const toggleHost = (host: HostId) => {
    const hidden = filters.hiddenHosts.includes(host);
    onFiltersChange({
      ...filters,
      hiddenHosts: hidden
        ? filters.hiddenHosts.filter((entry) => entry !== host)
        : [...filters.hiddenHosts, host],
    });
  };

  return (
    <div className={cn("flex flex-col", className)}>
      {modalities.length > 1 ? (
        <div className="flex gap-1 border-border border-b px-3 py-2">
          {modalities.map((modality) => (
            <button
              aria-label={`${MODALITY_LABELS[modality]} models`}
              aria-pressed={modality === resolvedActiveModality}
              className={cn(
                "rounded-field px-2.5 py-1 text-xs transition-colors",
                modality === resolvedActiveModality
                  ? "bg-badge-info-bg text-badge-info-text"
                  : "text-muted-foreground hover:bg-muted/50"
              )}
              key={modality}
              onClick={() => setActiveModality(modality)}
              type="button"
            >
              {MODALITY_LABELS[modality]}{" "}
              <span className="opacity-70">{counts[modality] ?? 0}</span>
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex items-center gap-2 border-border border-b px-3 py-2">
        <Input
          aria-label="Search models"
          className="h-8 min-w-0 flex-1 px-2 text-xs"
          onChange={(event) =>
            onFiltersChange({ ...filters, search: event.target.value })
          }
          placeholder="Search models"
          type="search"
          value={filters.search}
        />
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Sort models: ${MODEL_SORT_LABELS[sort]}`}
            className={ICON_TRIGGER_CLASS}
          >
            <ArrowUpDown className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup
              onValueChange={(next) => {
                if (isSortKey(next)) {
                  onSortChange(next);
                }
              }}
              value={sort}
            >
              {MODEL_SORT_KEYS.map((key) => (
                <DropdownMenuRadioItem key={key} value={key}>
                  {MODEL_SORT_LABELS[key]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        {selectableHosts.length > 1 ? (
          <Popover>
            <PopoverTrigger
              aria-label="Model sources"
              className={cn(ICON_TRIGGER_CLASS, "relative")}
              data-changed={sourcesChanged ? "true" : undefined}
            >
              <Server className="size-4" />
              {sourcesChanged ? (
                <span
                  aria-hidden="true"
                  className="absolute top-1 right-1 size-1.5 rounded-full bg-badge-info-text"
                />
              ) : null}
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="w-56 py-1"
              contentPadding="none"
            >
              <p className="px-3 pt-1.5 pb-1 text-muted-foreground text-xs">
                Sources
              </p>
              {selectableHosts.map((host) => (
                <Label className={SOURCE_ROW_CLASS} key={host}>
                  {HOST_LABELS[host]}
                  <Switch
                    checked={!filters.hiddenHosts.includes(host)}
                    onCheckedChange={() => toggleHost(host)}
                    size="sm"
                  />
                </Label>
              ))}
            </PopoverContent>
          </Popover>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-border border-b px-3 py-2">
        {TOGGLE_FILTERS.map((toggle) => (
          <button
            aria-pressed={filters[toggle.key]}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors",
              filters[toggle.key]
                ? "border-badge-info-border bg-badge-info-bg text-badge-info-text"
                : "border-border text-muted-foreground hover:bg-muted/50"
            )}
            key={toggle.key}
            onClick={() => toggleFilter(toggle.key)}
            type="button"
          >
            {filters[toggle.key] ? (
              <Check aria-hidden="true" className="size-3" />
            ) : null}
            {toggle.label}
          </button>
        ))}
        <span className="ml-auto text-muted-foreground text-xs">
          {visible.length} of {inModality.length}
        </span>
      </div>

      <AnimatePresence initial={false}>
        {isStale ? (
          <ExpandBlock key="stale-catalog">
            <p className="border-border border-b px-3 py-2 text-muted-foreground text-xs">
              Showing cached list — couldn&apos;t reach the model catalog.
            </p>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>

      <div className="max-h-80 overflow-y-auto">
        <AnimatePresence initial={false}>
          {isLoading && visible.length === 0 ? (
            <ExpandBlock key="loading-models">
              <p className="px-3 py-4 text-muted-foreground text-sm">
                Loading models...
              </p>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
        {visible.map((model) => (
          <ModelPickerRow
            isSelected={model.id === value}
            key={model.id}
            model={model}
            onSelect={onValueChange}
            state={states.get(model.id)}
          />
        ))}
        {!isLoading && visible.length === 0 ? (
          <p className="px-3 py-4 text-center text-muted-foreground text-sm">
            No models match these filters.
          </p>
        ) : null}
      </div>

      <button
        className="border-border border-t px-3 py-2 text-left text-muted-foreground text-xs hover:bg-muted/50"
        onClick={() =>
          onFiltersChange({
            search: "",
            recommendedOnly: false,
            imageInput: false,
            reasoning: false,
            hiddenHosts: [],
          })
        }
        type="button"
      >
        Clear filters to browse all {inModality.length} {resolvedActiveModality}{" "}
        models
      </button>
    </div>
  );
}
