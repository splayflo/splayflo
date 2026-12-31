import { motion } from "motion/react";
import * as React from "react";
import { Trash2, TrashX as TrashXIcon } from "@/icons";
import { MOTION_SPRING } from "@/motion";
import { cn } from "@/utils/cn";
import { Badge } from "../Badge";
import { filterVersions } from "./utils/filterVersions";
import { formatVersionId } from "./utils/formatVersionId";
import { VersionDetailsCard } from "./VersionDetailsCard";
import type { Version } from "./VersionPicker.types";

type VersionPickerListProps = {
  versions: Version[];
  selectedId: Version["id"];
  query: string;
  onQueryChange: (query: string) => void;
  onSelect: (id: Version["id"]) => void;
  /** When set, every row carries its own delete target. */
  onDelete?: (id: Version["id"]) => void;
  deleteDisabled?: boolean;
  deleteDisabledReason?: string;
};

export function VersionPickerList({
  versions,
  selectedId,
  query,
  onQueryChange,
  onSelect,
  onDelete,
  deleteDisabled = false,
  deleteDisabledReason,
}: VersionPickerListProps) {
  const filtered = filterVersions(versions, query);
  const [requestedIndex, setActiveIndex] = React.useState(() =>
    Math.max(
      0,
      filtered.findIndex((version) => version.id === selectedId)
    )
  );
  // The list stays open across deletes, so the row that was active can be the
  // one that just went; the highlight and details card fall back to the new last row.
  const activeIndex = Math.max(
    0,
    Math.min(requestedIndex, filtered.length - 1)
  );
  const rootRef = React.useRef<HTMLDivElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const cardRef = React.useRef<HTMLDivElement>(null);
  const [cardOffset, setCardOffset] = React.useState(0);
  const active = filtered.at(activeIndex);
  // The row whose delete is one tap from committing. A tooltip never opens on
  // a touch device, so the confirm is a state of the row, not a hover hint.
  const [armedId, setArmedId] = React.useState<Version["id"] | null>(null);

  // Keeps the side card level with the active row, inside the popover.
  const alignCard = React.useCallback(() => {
    const root = rootRef.current;
    const row = listRef.current?.querySelector('[data-active="true"]');
    if (!(root && row)) {
      return;
    }
    const top =
      row.getBoundingClientRect().top - root.getBoundingClientRect().top;
    const maxTop = root.clientHeight - (cardRef.current?.offsetHeight ?? 0);
    setCardOffset(Math.max(0, Math.min(top, maxTop)));
  }, []);

  React.useEffect(() => {
    const row = listRef.current?.querySelector('[data-active="true"]');
    row?.scrollIntoView({ block: "nearest" });
    alignCard();
  }, [activeIndex, alignCard]);

  // A delete shrinks the list under a card that keeps its old offset, so the
  // card would hang out of the popover's bottom edge until the next hover.
  React.useEffect(() => {
    const root = rootRef.current;
    if (!root) {
      return;
    }
    const observer = new ResizeObserver(alignCard);
    observer.observe(root);
    return () => observer.disconnect();
  }, [alignCard]);

  const handleQueryChange = (next: string) => {
    onQueryChange(next);
    setActiveIndex(0);
    setArmedId(null);
  };

  const handleDeleteClick = (id: Version["id"]) => {
    if (armedId === id) {
      setArmedId(null);
      onDelete?.(id);
      return;
    }
    setArmedId(id);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) => Math.min(current + 1, filtered.length - 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) => Math.max(current - 1, 0));
      return;
    }
    if (event.key === "Enter") {
      const target = filtered[activeIndex];
      if (target) {
        event.preventDefault();
        onSelect(target.id);
      }
    }
  };

  return (
    <div className="flex items-start" ref={rootRef}>
      <div className={cn("shrink-0 p-1.5", onDelete ? "w-72" : "w-60")}>
        <div className="mb-1 flex items-center gap-1.5 rounded-field border border-glass-inset-border bg-glass-inset-bg px-2 py-1.5">
          <svg
            aria-hidden
            className="size-3 shrink-0 text-muted-foreground"
            fill="none"
            viewBox="0 0 16 16"
          >
            <title>search</title>
            <circle
              cx="7"
              cy="7"
              r="4.5"
              stroke="currentColor"
              strokeWidth="1.6"
            />
            <path
              d="m10.5 10.5 3 3"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="1.6"
            />
          </svg>
          <input
            aria-label="Search versions"
            autoFocus
            className="min-w-0 flex-1 bg-transparent font-mono text-foreground text-xs outline-none placeholder:text-muted-foreground"
            onChange={(event) => handleQueryChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search versions…"
            value={query}
          />
        </div>
        <div
          className="flex max-h-56 flex-col gap-px overflow-y-auto"
          onScroll={() => {
            alignCard();
            setArmedId(null);
          }}
          ref={listRef}
          role="listbox"
        >
          {filtered.length === 0 ? (
            <div className="px-2 py-4 text-center font-mono text-muted-foreground text-xs">
              No matching versions
            </div>
          ) : (
            filtered.map((version, index) => {
              const isSelected = version.id === selectedId;
              const isActive = index === activeIndex;
              const isArmed = armedId === version.id;
              return (
                <div
                  aria-selected={isSelected}
                  className={cn(
                    "flex items-stretch rounded-[5px] text-xs",
                    isSelected && "bg-secondary/60",
                    isActive && !isArmed && "bg-overlay-hover",
                    isArmed &&
                      "bg-badge-danger-bg text-badge-danger-text outline outline-1 outline-badge-danger-text -outline-offset-1",
                    isActive &&
                      !isArmed &&
                      "outline outline-1 outline-ring -outline-offset-1"
                  )}
                  data-active={isActive || undefined}
                  key={String(version.id)}
                  onClick={() => onSelect(version.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(version.id);
                    }
                  }}
                  onMouseEnter={() => setActiveIndex(index)}
                  role="option"
                  tabIndex={0}
                >
                  <span className="flex min-h-7 pointer-coarse:min-h-11 min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left">
                    <span className="flex w-12 shrink-0 items-center gap-1 font-mono tabular-nums">
                      <span className="w-3 shrink-0 text-primary">
                        {isSelected ? (
                          <svg
                            aria-hidden
                            className="size-3"
                            fill="none"
                            viewBox="0 0 16 16"
                          >
                            <title>selected</title>
                            <path
                              d="m3 8.5 3.5 3.5L13 5"
                              stroke="currentColor"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2"
                            />
                          </svg>
                        ) : null}
                      </span>
                      {formatVersionId(version.displayId ?? version.id)}
                    </span>
                    {isArmed ? (
                      <span className="min-w-0 flex-1 truncate font-medium">
                        {`Delete ${formatVersionId(version.displayId ?? version.id)}?`}
                      </span>
                    ) : (
                      <>
                        {version.details ? (
                          <>
                            <span className="min-w-0 flex-1 truncate text-foreground">
                              {version.details.model}
                            </span>
                            <span className="shrink-0 text-muted-foreground tabular-nums">
                              {version.details.took}
                            </span>
                            {version.details.mock ? (
                              <Badge colorScheme="warning" size="sm">
                                mock
                              </Badge>
                            ) : null}
                          </>
                        ) : (
                          <span className="min-w-0 flex-1 truncate text-muted-foreground">
                            {version.label ?? version.timestamp}
                          </span>
                        )}
                        {version.tag ? (
                          <Badge colorScheme="info" size="sm">
                            {version.tag}
                          </Badge>
                        ) : null}
                      </>
                    )}
                  </span>
                  {onDelete ? (
                    <button
                      aria-label={`Delete ${formatVersionId(version.displayId ?? version.id)}`}
                      className={cn(
                        "ml-0.5 flex pointer-coarse:w-11 w-7 shrink-0 items-center justify-center rounded-r-[5px] border-glass-border-strong border-l text-muted-foreground",
                        "hover:bg-badge-danger-bg hover:text-badge-danger-text",
                        "disabled:pointer-events-none disabled:opacity-40",
                        isArmed && "text-badge-danger-text",
                        !(isActive || isArmed) && "pointer-fine:invisible"
                      )}
                      disabled={deleteDisabled}
                      onClick={(event) => {
                        event.stopPropagation();
                        handleDeleteClick(version.id);
                      }}
                      title="Delete this version"
                      type="button"
                    >
                      {isArmed ? (
                        <TrashXIcon className="size-3.5" />
                      ) : (
                        <Trash2 aria-hidden className="size-3.5" />
                      )}
                    </button>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
        {onDelete && deleteDisabled && deleteDisabledReason ? (
          <p className="px-2 pt-1.5 text-muted-foreground text-xs">
            {deleteDisabledReason}
          </p>
        ) : null}
      </div>
      {active?.details ? (
        <motion.div
          animate={{ y: cardOffset }}
          className="w-56 shrink-0 border-glass-inset-border border-l px-2.5 py-2"
          initial={false}
          ref={cardRef}
          transition={MOTION_SPRING.settle}
        >
          <VersionDetailsCard
            details={active.details}
            id={active.displayId ?? active.id}
            tag={active.tag}
          />
        </motion.div>
      ) : null}
    </div>
  );
}
