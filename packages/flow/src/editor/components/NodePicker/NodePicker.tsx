import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@splayflo/uikit";
import * as React from "react";
import { groupPickerItems } from "./groupPickerItems";
import type { NodePickerItem } from "./pickerItemFromDefinition";
import { pickerItemValue } from "./pickerItemValue";
import { placePicker } from "./placePicker";

type NodePickerProps = {
  screenPosition: { x: number; y: number };
  items: NodePickerItem[];
  onPick: (kind: string, presetModelRef?: string) => void;
  onClose: () => void;
};

export function NodePicker({
  screenPosition,
  items,
  onPick,
  onClose,
}: NodePickerProps) {
  const ref = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const stage = el.offsetParent;
    const { x, y } =
      stage instanceof HTMLElement
        ? placePicker(
            screenPosition,
            { width: el.offsetWidth, height: el.offsetHeight },
            { width: stage.clientWidth, height: stage.clientHeight }
          )
        : screenPosition;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  }, [screenPosition]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [onClose]);

  return (
    <div className="absolute z-30 w-52" ref={ref}>
      <Command className="rounded-xl border border-glass-border bg-glass-bg/92 shadow-lg backdrop-blur-[18px]">
        <CommandInput autoFocus placeholder="Search nodes…" />
        <CommandList className="p-1.5">
          <CommandEmpty>No match</CommandEmpty>
          {groupPickerItems(items).map((entry) => {
            if (entry.type === "ungrouped") {
              const { kind, label } = entry.item;
              return (
                <CommandItem
                  className="px-2.5 pointer-coarse:py-3"
                  key={kind}
                  onSelect={() => {
                    onPick(kind);
                  }}
                  value={pickerItemValue(entry.item)}
                >
                  {label}
                </CommandItem>
              );
            }
            return (
              <CommandGroup
                className="[&_[cmdk-group-heading]]:text-section [&_[cmdk-group-heading]]:uppercase"
                heading={entry.heading}
                key={entry.heading}
              >
                {entry.items.map((item) => (
                  <CommandItem
                    className="pointer-coarse:py-3 pr-2.5 pl-6"
                    key={item.presetModelRef ?? item.kind}
                    onSelect={() => {
                      if (item.presetModelRef === undefined) {
                        onPick(item.kind);
                      } else {
                        onPick(item.kind, item.presetModelRef);
                      }
                    }}
                    value={pickerItemValue(item)}
                  >
                    {item.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            );
          })}
        </CommandList>
      </Command>
    </div>
  );
}
