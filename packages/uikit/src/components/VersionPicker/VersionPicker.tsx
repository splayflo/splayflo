import { motion } from "motion/react";
import * as React from "react";
import {
  MOTION_EASE,
  MOTION_MS,
  MOTION_SPRING,
  useMotionReduced,
} from "@/motion";
import { cn } from "@/utils/cn";
import { buttonHeightClasses } from "../Button";
import { Popover, PopoverContent, PopoverTrigger } from "../Popover";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../Tooltip";
import { findVersionIndex } from "./utils/findVersionIndex";
import { formatVersionId } from "./utils/formatVersionId";
import { ordinalProgress } from "./utils/ordinalProgress";
import { VersionDetailsCard } from "./VersionDetailsCard";
import type { Version, VersionPickerProps } from "./VersionPicker.types";
import { VersionPickerList } from "./VersionPickerList";

const SLIDE_PX = 8;

// Heights come from the Button scale so the picker and the Run button in the
// same footer are always the same height.
const sizeClasses: Record<NonNullable<VersionPickerProps["size"]>, string> = {
  xs: buttonHeightClasses.xs,
  sm: buttonHeightClasses.sm,
};

const chevronClasses =
  "flex w-[25px] shrink-0 items-center justify-center rounded-[5px] text-muted-foreground hover:bg-overlay-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";

export function VersionPicker({
  versions,
  value,
  onChange,
  size = "xs",
  disabled = false,
  onDelete,
  deleteDisabled = false,
  deleteDisabledReason,
  className,
}: VersionPickerProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [tipOpen, setTipOpen] = React.useState(false);
  const stepDirectionRef = React.useRef<"older" | "newer" | null>(null);
  // A skipped animation still paints `initial` for a frame or more, so under
  // reduce motion the stepped label mounts already in place.
  const reduced = useMotionReduced();

  React.useEffect(() => {
    if (disabled) {
      setOpen(false);
    }
  }, [disabled]);

  const index = findVersionIndex(versions, value);
  const current = versions.at(index);
  const progress = ordinalProgress(index, versions.length);
  const atNewest = index === 0;
  const atOldest = index >= versions.length - 1;

  if (!current) {
    return null;
  }

  const step = (direction: "older" | "newer") => {
    if (disabled) {
      return;
    }
    const nextIndex = direction === "older" ? index + 1 : index - 1;
    const next = versions.at(nextIndex);
    if (!next) {
      return;
    }
    stepDirectionRef.current = direction;
    onChange(next.id);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (disabled && nextOpen) {
      return;
    }
    setOpen(nextOpen);
    if (nextOpen) {
      setQuery("");
    }
  };

  const handleSelect = (id: Version["id"]) => {
    stepDirectionRef.current = null;
    setOpen(false);
    onChange(id);
  };

  const slideFrom =
    stepDirectionRef.current === "newer"
      ? SLIDE_PX
      : stepDirectionRef.current === "older"
        ? -SLIDE_PX
        : 0;

  return (
    <TooltipProvider>
      <Tooltip
        onOpenChange={setTipOpen}
        open={tipOpen && !open && current.details !== undefined}
      >
        <Popover onOpenChange={handleOpenChange} open={open}>
          <div
            className={cn(
              "inline-flex items-stretch rounded-field border border-glass-border-strong bg-glass-bg p-0.5 shadow-[0_1px_4px_var(--glass-shadow)] backdrop-blur-[8px]",
              sizeClasses[size],
              className
            )}
          >
            <PopoverTrigger asChild>
              <TooltipTrigger asChild>
                <button
                  aria-haspopup="listbox"
                  className="flex flex-col items-stretch justify-center gap-0.75 rounded-[5px] px-1.5 py-0.5 font-mono text-foreground text-xs tabular-nums leading-none hover:bg-overlay-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring data-[state=open]:bg-overlay-hover"
                  disabled={disabled}
                  type="button"
                >
                  <span className="flex flex-col items-stretch gap-0.75">
                    <span className="inline-flex min-w-11 items-center justify-end gap-1.5">
                      <motion.span
                        animate={{ opacity: 1, x: 0 }}
                        initial={reduced ? false : { opacity: 0, x: slideFrom }}
                        key={String(current.id)}
                        transition={MOTION_SPRING.settle}
                      >
                        {formatVersionId(current.displayId ?? current.id)}
                      </motion.span>
                      <motion.svg
                        animate={{ rotate: open ? 180 : 0 }}
                        aria-hidden
                        className="size-[9px] shrink-0 text-muted-foreground"
                        fill="none"
                        transition={{
                          duration: MOTION_MS.feedback / 1000,
                          ease: MOTION_EASE.move,
                        }}
                        viewBox="0 0 16 16"
                      >
                        <title>chevron</title>
                        <path
                          d="m4 6 4 4 4-4"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="1.8"
                        />
                      </motion.svg>
                    </span>
                    <span
                      aria-hidden
                      className="relative block h-0.5 w-full rounded-[1px] bg-border"
                      data-testid="version-progress"
                    >
                      <motion.span
                        animate={{ scaleX: progress }}
                        className="absolute inset-0 origin-left rounded-[1px] bg-primary"
                        initial={false}
                        transition={{
                          duration: MOTION_MS.progress / 1000,
                          ease: MOTION_EASE.move,
                        }}
                      />
                    </span>
                  </span>
                </button>
              </TooltipTrigger>
            </PopoverTrigger>
            <span className="mx-1 my-[3px] w-px shrink-0 bg-glass-inset-border" />
            <button
              aria-label="Older version"
              className={chevronClasses}
              disabled={disabled || atOldest}
              onClick={() => step("older")}
              type="button"
            >
              <svg
                aria-hidden
                className="size-3"
                fill="none"
                viewBox="0 0 16 16"
              >
                <title>chevron-left</title>
                <path
                  d="M10 3 5 8l5 5"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                />
              </svg>
            </button>
            <button
              aria-label="Newer version"
              className={chevronClasses}
              disabled={disabled || atNewest}
              onClick={() => step("newer")}
              type="button"
            >
              <svg
                aria-hidden
                className="size-3"
                fill="none"
                viewBox="0 0 16 16"
              >
                <title>chevron-right</title>
                <path
                  d="m6 3 5 5-5 5"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                />
              </svg>
            </button>
          </div>
          {current.details ? (
            <TooltipContent className="w-56 px-2.5 py-2" side="top">
              <VersionDetailsCard
                details={current.details}
                id={current.displayId ?? current.id}
                tag={current.tag}
              />
            </TooltipContent>
          ) : null}
          <PopoverContent
            align="start"
            className="w-auto"
            contentPadding="none"
            inertOnClose
            onEscapeKeyDown={(event) => {
              if (query !== "") {
                event.preventDefault();
                setQuery("");
              }
            }}
          >
            <VersionPickerList
              deleteDisabled={deleteDisabled}
              deleteDisabledReason={deleteDisabledReason}
              onDelete={onDelete}
              onQueryChange={setQuery}
              onSelect={handleSelect}
              query={query}
              selectedId={value}
              versions={versions}
            />
          </PopoverContent>
        </Popover>
      </Tooltip>
    </TooltipProvider>
  );
}
