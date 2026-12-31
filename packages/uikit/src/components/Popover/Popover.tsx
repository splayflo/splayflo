import * as PopoverPrimitive from "@radix-ui/react-popover";
import * as React from "react";
import { forwardRef } from "react";
import { cn } from "@/utils/cn";
import { useInertOnClose } from "@/utils/useInertOnClose";
import { useOutsidePress } from "@/utils/useOutsidePress";

type PopoverDismiss = {
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onContentPointerDownCapture: () => void;
};

const PopoverDismissContext = React.createContext<PopoverDismiss | null>(null);

/**
 * Closes on a press outside the trigger and content, on top of Radix's own
 * dismissal, which misses presses on the canvas (see `useOutsidePress`).
 */
function Popover({
  defaultOpen = false,
  onOpenChange,
  open: openProp,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const open = openProp ?? uncontrolledOpen;
  const openRef = React.useRef(open);
  openRef.current = open;
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  const handleOpenChange = (next: boolean) => {
    if (openProp === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
  };

  const { onPointerDownCapture } = useOutsidePress(open, (target) => {
    // Radix may have closed it already; the trigger toggles it on its own.
    if (!openRef.current || triggerRef.current?.contains(target)) {
      return;
    }
    handleOpenChange(false);
  });

  const dismiss = React.useMemo(
    () => ({ triggerRef, onContentPointerDownCapture: onPointerDownCapture }),
    [onPointerDownCapture]
  );

  return (
    <PopoverDismissContext.Provider value={dismiss}>
      <PopoverPrimitive.Root
        data-slot="popover"
        onOpenChange={handleOpenChange}
        open={open}
        {...props}
      />
    </PopoverDismissContext.Provider>
  );
}

function PopoverTrigger({
  ref,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
  const dismiss = React.useContext(PopoverDismissContext);
  const setRef = React.useCallback(
    (node: HTMLButtonElement | null) => {
      if (dismiss) {
        dismiss.triggerRef.current = node;
      }
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [dismiss, ref]
  );
  return (
    <PopoverPrimitive.Trigger
      data-slot="popover-trigger"
      ref={setRef}
      {...props}
    />
  );
}

const PopoverContent = forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content> & {
    contentPadding?: "default" | "none";
    inertOnClose?: boolean;
    width?: "default" | "trigger";
  }
>(
  (
    {
      align = "center",
      className,
      contentPadding = "default",
      inertOnClose = false,
      onPointerDownCapture,
      sideOffset = 4,
      width = "default",
      ...props
    },
    ref
  ) => {
    const dismiss = React.useContext(PopoverDismissContext);
    const contentRef = useInertOnClose(ref, inertOnClose);
    return (
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align={align}
          className={cn(
            "relative z-50 rounded-box border border-glass-border-strong bg-glass-bg-heavy text-popover-foreground outline-none",
            width === "default" ? "w-72" : "w-(--radix-popover-trigger-width)",
            contentPadding === "default" ? "p-4" : "p-0",
            "shadow-[0_8px_32px_var(--glass-shadow)] backdrop-blur-[16px] backdrop-saturate-150",
            "data-[state=closed]:animate-overlay-close data-[state=open]:animate-overlay-open",
            className
          )}
          data-slot="popover-content"
          onPointerDownCapture={(event) => {
            dismiss?.onContentPointerDownCapture();
            onPointerDownCapture?.(event);
          }}
          ref={contentRef}
          sideOffset={sideOffset}
          {...props}
        />
      </PopoverPrimitive.Portal>
    );
  }
);

PopoverContent.displayName = PopoverPrimitive.Content.displayName;

function PopoverAnchor(
  props: React.ComponentProps<typeof PopoverPrimitive.Anchor>
) {
  return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props} />;
}

export { Popover, PopoverAnchor, PopoverContent, PopoverTrigger };
