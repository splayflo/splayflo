import * as SelectPrimitive from "@radix-ui/react-select";
import type * as React from "react";
import {
  Check as CheckIcon,
  ChevronDown as ChevronDownIcon,
  ChevronUp as ChevronUpIcon,
} from "@/icons";
import { cn } from "@/utils/cn";
import { useInertOnClose } from "@/utils/useInertOnClose";

const triggerClasses =
  "flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-field border border-input bg-transparent px-3 font-mono text-sm font-medium text-foreground outline-none transition-[border-color,outline-color,color] focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 data-[placeholder]:text-muted-foreground data-[size=default]:h-10 data-[size=sm]:h-9 data-[size=xs]:h-7 data-[size=xs]:gap-1 data-[size=xs]:px-2 data-[size=xs]:text-xs [&_svg]:pointer-events-none [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0 [&_svg]:opacity-50";

const contentClasses =
  "relative z-50 max-h-[var(--radix-select-content-available-height)] min-w-32 overflow-x-hidden overflow-y-auto rounded-box border border-glass-border-strong bg-glass-bg-heavy text-popover-foreground shadow-[0_8px_32px_var(--glass-shadow)] backdrop-blur-[16px] backdrop-saturate-150 data-[state=open]:animate-overlay-open data-[state=closed]:animate-overlay-close";

const itemClasses =
  "relative flex w-full cursor-default select-none items-center gap-2 rounded-field py-1.5 pr-8 pl-2 font-mono text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground";

const labelClasses = "px-2 py-1.5 font-mono text-muted-foreground text-xs";

const scrollButtonClasses =
  "flex cursor-default items-center justify-center py-1 text-foreground";

function Select(props: React.ComponentProps<typeof SelectPrimitive.Root>) {
  return <SelectPrimitive.Root data-slot="select" {...props} />;
}

function SelectGroup(
  props: React.ComponentProps<typeof SelectPrimitive.Group>
) {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />;
}

function SelectValue(
  props: React.ComponentProps<typeof SelectPrimitive.Value>
) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

function SelectTrigger({
  children,
  className,
  size = "default",
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
  /** `xs` is the 28px node shell control height. */
  size?: "default" | "sm" | "xs";
}) {
  return (
    <SelectPrimitive.Trigger
      className={cn(triggerClasses, className)}
      data-size={size}
      data-slot="select-trigger"
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDownIcon className="h-4 w-4 opacity-50" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({
  portalContainer,
  align = "center",
  children,
  className,
  position = "item-aligned",
  ref,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content> & {
  portalContainer?: HTMLElement | null;
}) {
  const contentRef = useInertOnClose(ref);
  return (
    <SelectPrimitive.Portal container={portalContainer}>
      <SelectPrimitive.Content
        align={align}
        className={cn(contentClasses, className)}
        data-slot="select-content"
        position={position}
        ref={contentRef}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport className="p-1">
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      className={cn(labelClasses, className)}
      data-slot="select-label"
      {...props}
    />
  );
}

function SelectItem({
  children,
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      className={cn(itemClasses, className)}
      data-slot="select-item"
      {...props}
    >
      <span
        className="absolute right-2 flex h-3.5 w-3.5 items-center justify-center"
        data-slot="select-item-indicator"
      >
        <SelectPrimitive.ItemIndicator>
          <CheckIcon className="h-4 w-4" />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      className={cn("pointer-events-none -mx-1 my-1 h-px bg-border", className)}
      data-slot="select-separator"
      {...props}
    />
  );
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpButton>) {
  return (
    <SelectPrimitive.ScrollUpButton
      className={cn(scrollButtonClasses, className)}
      data-slot="select-scroll-up-button"
      {...props}
    >
      <ChevronUpIcon className="h-4 w-4" />
    </SelectPrimitive.ScrollUpButton>
  );
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownButton>) {
  return (
    <SelectPrimitive.ScrollDownButton
      className={cn(scrollButtonClasses, className)}
      data-slot="select-scroll-down-button"
      {...props}
    >
      <ChevronDownIcon className="h-4 w-4" />
    </SelectPrimitive.ScrollDownButton>
  );
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
