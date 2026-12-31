import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group";
import {
  type AnimationPlaybackControls,
  animate,
  motion,
  useMotionValue,
} from "motion/react";
import { useLayoutEffect, useRef } from "react";
import { MOTION_SPRING, useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";
import { buttonHeightClasses } from "../Button";

export type SegmentedControlItem = {
  value: string;
  label: string;
  disabled?: boolean;
};

export type SegmentedControlProps = {
  value: string;
  onValueChange: (value: string) => void;
  /** Allows a caller to record an explicit choice of the displayed default. */
  onValueReselect?: (value: string) => void;
  items: readonly SegmentedControlItem[];
  disabled?: boolean;
  className?: string;
};

export function SegmentedControl(props: SegmentedControlProps) {
  const track = useRef<HTMLDivElement>(null);
  const positioned = useRef(false);
  const x = useMotionValue(0);
  const width = useMotionValue(0);
  const reduced = useMotionReduced();
  const selectedItem = props.items.find((item) => item.value === props.value);

  useLayoutEffect(() => {
    const control = track.current;
    if (!control) {
      return;
    }
    let animations: AnimationPlaybackControls[] = [];
    let measuredX: number | undefined;
    let measuredWidth: number | undefined;
    const measure = (snap: boolean) => {
      const selected = control.querySelector<HTMLElement>(
        '[data-slot="segmented-control-item"][data-state="on"]'
      );
      if (!selected) {
        positioned.current = false;
        return;
      }
      const frame = control.getBoundingClientRect();
      const css = getComputedStyle(control);
      const layoutWidth = Number.parseFloat(css.width);
      // Hidden controls wait for the ResizeObserver to see their first layout.
      if (!(layoutWidth > 0) || frame.width <= 0) {
        return;
      }
      const item = selected.getBoundingClientRect();
      // Rectangles include canvas zoom/transforms; Motion needs local pixels.
      // Computed borders preserve fractions that clientLeft would round off.
      const scale = frame.width / layoutWidth;
      const nextX =
        (item.left - frame.left) / scale -
        Number.parseFloat(css.borderLeftWidth);
      const nextWidth = item.width / scale;
      // Initial observer delivery must not interrupt a selection spring.
      if (snap && nextX === measuredX && nextWidth === measuredWidth) {
        return;
      }
      measuredX = nextX;
      measuredWidth = nextWidth;
      for (const animation of animations) {
        animation.stop();
      }
      if (snap || reduced || !positioned.current) {
        x.jump(nextX);
        width.jump(nextWidth);
      } else {
        animations = [
          animate(x, nextX, MOTION_SPRING.settle),
          animate(width, nextWidth, MOTION_SPRING.settle),
        ];
      }
      positioned.current = true;
    };
    measure(false);
    const observer = new ResizeObserver(() => {
      measure(true);
    });
    observer.observe(control);
    // A font load can change item widths inside a fixed-size track.
    for (const item of control.querySelectorAll(
      '[data-slot="segmented-control-item"]'
    )) {
      observer.observe(item);
    }
    return () => {
      observer.disconnect();
      for (const animation of animations) {
        animation.stop();
      }
    };
  }, [props.value, props.items, reduced, x, width]);

  return (
    <ToggleGroupPrimitive.Root
      className={cn(
        // `bg-muted` alone was picked against an opaque page; on a glass node
        // card it lands within 0.005 lightness of the surface, so the track was
        // invisible and only the selected pill read — leaving it floating with
        // loose labels beside it. The card makes its own insets legible with a
        // hairline, not with fill contrast, so the track borrows that recipe.
        // Height comes from the Button scale, like every other shell control,
        // so the header row can't grow around this one.
        // The approved softer track adds 2px to the field radius. Its 1px
        // border plus 1px padding leave the inner field corners concentric.
        "relative isolate inline-flex w-full items-center gap-0.5 rounded-[calc(var(--radius-field)+2px)] border border-glass-inset-border bg-glass-inset-bg p-px",
        buttonHeightClasses.xs,
        props.className
      )}
      data-slot="segmented-control"
      disabled={props.disabled}
      onValueChange={(next: string) => {
        if (next === "") {
          props.onValueReselect?.(props.value);
          return;
        }
        const item = props.items.find((entry) => entry.value === next);
        if (item === undefined || item.disabled === true) {
          return;
        }
        props.onValueChange(next);
      }}
      ref={track}
      type="single"
      value={props.value}
    >
      <motion.span
        aria-hidden="true"
        className={cn(
          // CSS owns vertical fit; only horizontal position and width move.
          "pointer-events-none absolute inset-y-px left-0 z-0 rounded-field bg-glass-raised-bg shadow-[0_1px_2px_color-mix(in_oklab,var(--glass-shadow)_60%,transparent)]",
          (props.disabled || selectedItem?.disabled) && "opacity-40"
        )}
        data-slot="segmented-control-thumb"
        hidden={selectedItem === undefined}
        style={{ x, width }}
      />
      {props.items.map((item) => (
        <ToggleGroupPrimitive.Item
          aria-disabled={item.disabled === true ? true : undefined}
          className={cn(
            // `h-full` rather than its own padding: the track owns the height,
            // so the border can't push the row past the shell-control size.
            // 28px track, 2px total inset: 24px items with 6px corners.
            "relative z-10 flex h-full flex-1 items-center justify-center rounded-field px-2 font-medium text-muted-foreground text-xs outline-none transition-colors",
            "hover:text-foreground",
            "focus-visible:outline-[3px] focus-visible:outline-ring",
            "aria-disabled:cursor-not-allowed aria-disabled:opacity-40",
            "disabled:cursor-not-allowed disabled:opacity-40",
            "data-[state=on]:text-foreground"
          )}
          data-slot="segmented-control-item"
          key={item.value}
          value={item.value}
        >
          {item.label}
        </ToggleGroupPrimitive.Item>
      ))}
    </ToggleGroupPrimitive.Root>
  );
}
