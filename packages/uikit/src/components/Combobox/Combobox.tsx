import * as React from "react";
import { Check, ChevronsUpDown } from "@/icons";
import { cn } from "@/utils/cn";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../Command";
import { Popover, PopoverContent, PopoverTrigger } from "../Popover";

const triggerClasses =
  "flex h-10 w-full cursor-pointer items-center justify-between gap-2 whitespace-nowrap rounded-field border border-input/80 bg-transparent px-3 font-mono text-sm font-medium text-foreground outline-none transition-[border-color,outline-color,color] focus-visible:border-ring/80 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

export type ComboboxItem<T> = {
  key: string;
  label: string;
  data: T;
};

export type ComboboxGroup<T> = {
  heading: string;
  items: ComboboxItem<T>[];
};

export type ComboboxProps<T> = {
  groups: ComboboxGroup<T>[];
  value?: string | null;
  selectedLabel?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  isLoading?: boolean;
  emptyText?: string;
  className?: string;
  onSearch: (query: string) => void;
  onSelect: (key: string, data: T) => void;
};

export function Combobox<T>({
  groups,
  value,
  selectedLabel,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  isLoading = false,
  emptyText = "No results found.",
  className,
  onSearch,
  onSelect,
}: ComboboxProps<T>) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeItemKey, setActiveItemKey] = React.useState<string | null>(null);
  const isInputModeRef = React.useRef(true);

  const visibleItems = React.useMemo(
    () => groups.flatMap((group) => group.items),
    [groups]
  );

  const hasResults = visibleItems.length > 0;
  const showEmpty = !(isLoading || hasResults);
  const firstItemKey = visibleItems[0]?.key ?? null;
  const activeItemIndex =
    activeItemKey === null
      ? -1
      : visibleItems.findIndex((item) => item.key === activeItemKey);

  const resetActiveItem = React.useCallback(() => {
    isInputModeRef.current = true;
    setActiveItemKey(null);
  }, []);

  React.useEffect(() => {
    resetActiveItem();
  }, [open, query, resetActiveItem]);

  React.useEffect(() => {
    if (activeItemKey === null) {
      return;
    }

    if (visibleItems.some((item) => item.key === activeItemKey)) {
      return;
    }

    resetActiveItem();
  }, [activeItemKey, resetActiveItem, visibleItems]);

  const handleSearch = (q: string) => {
    setQuery(q);
    onSearch(q);
  };

  const handleSelect = (key: string) => {
    const item = visibleItems.find((candidate) => candidate.key === key);
    if (item) {
      onSelect(key, item.data);
    }
    resetActiveItem();
    setOpen(false);
  };

  const resolvedSelectedLabel =
    selectedLabel ??
    visibleItems.find((item) => item.key === value)?.label ??
    null;

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && activeItemKey === null && firstItemKey) {
      event.preventDefault();
      event.stopPropagation();
      isInputModeRef.current = false;
      setActiveItemKey(firstItemKey);
      return;
    }

    if (event.key === "ArrowUp" && activeItemIndex === 0) {
      event.preventDefault();
      event.stopPropagation();
      resetActiveItem();
    }
  };

  const handleActiveItemChange = (nextKey: string) => {
    if (isInputModeRef.current && activeItemKey === null) {
      return;
    }

    setActiveItemKey(nextKey || null);
  };

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <button
          aria-expanded={open}
          className={cn(triggerClasses, className)}
          data-slot="combobox-trigger"
          role="combobox"
          type="button"
        >
          <span
            className={cn(
              "min-w-0 flex-1 truncate text-left",
              !resolvedSelectedLabel && "text-muted-foreground"
            )}
          >
            {resolvedSelectedLabel ?? placeholder}
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent contentPadding="none" width="trigger">
        <Command
          onValueChange={handleActiveItemChange}
          shouldFilter={false}
          value={activeItemKey ?? ""}
        >
          <CommandInput
            isLoading={isLoading}
            onKeyDown={handleInputKeyDown}
            onValueChange={handleSearch}
            placeholder={searchPlaceholder}
            value={query}
          />
          <CommandList>
            {showEmpty && <CommandEmpty>{emptyText}</CommandEmpty>}
            {groups.map((group) => (
              <CommandGroup heading={group.heading} key={group.heading}>
                {group.items.map((item) => (
                  <CommandItem
                    key={item.key}
                    onMouseMove={() => {
                      isInputModeRef.current = false;
                      setActiveItemKey(item.key);
                    }}
                    onSelect={handleSelect}
                    value={item.key}
                  >
                    <Check
                      className={cn(
                        "mr-2 h-4 w-4",
                        value === item.key ? "opacity-100" : "opacity-0"
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
