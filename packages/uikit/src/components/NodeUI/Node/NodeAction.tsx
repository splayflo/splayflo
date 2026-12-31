import { cva, type VariantProps } from "cva";
import * as React from "react";
import { cn } from "@/utils/cn";
import {
  NODE_SHELL_CONTROL_HEIGHT_CLASS,
  NODE_SHELL_CONTROL_SQUARE_CLASS,
} from "./Node.tokens";

/**
 * Controls seated on a 20px line — the rename pencil, the naming sparkle inside
 * the field, the grip and detach controls on a fan-in row — are 18px, not the
 * 28px shell square: a shell control would overhang the line.
 * Keep this a complete literal so Tailwind can detect and generate the class.
 */
const NODE_TITLE_CONTROL_SQUARE_CLASS = "size-[1.125rem]";

export const nodeActionVariants = cva(
  [
    // `nodrag nopan`: a press on a node button never moves the node or the
    // canvas. On iPad an Apple Pencil tap on the header's close button did
    // nothing while a finger tap closed the node; React Flow's drag owned
    // that press and calls `preventDefault` on each of its `touchmove`s,
    // which a Pencil tap, unlike a finger's, can produce.
    "nodrag nopan",
    "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md transition-colors",
    "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent",
  ],
  {
    variants: {
      tone: {
        default: [
          "text-muted-foreground hover:bg-glass-inset-bg hover:text-foreground",
          "disabled:hover:text-muted-foreground",
        ],
        danger: [
          "text-muted-foreground hover:bg-badge-danger-bg hover:text-badge-danger-text",
          "disabled:hover:text-muted-foreground",
        ],
        // Inside a tinted `Node.StatusPanel` the muted label and the glass
        // hairline land within a hair of the tint and the action reads as
        // plain text, so it takes the panel's own colour instead.
        inherit: "text-inherit hover:bg-current/10",
      },
      shape: {
        icon: ["p-0 [&_svg]:size-3.5", NODE_SHELL_CONTROL_SQUARE_CLASS],
        // Seated on a 20px line — inside the rename field, beside the name, or
        // on a fan-in row — where the 28px shell square would overflow the line
        // box and paint its hover fill across the neighbouring border.
        inline: [
          "rounded p-0",
          NODE_TITLE_CONTROL_SQUARE_CLASS,
          "[&_svg]:size-3",
        ],
        // A label alone reads as a caption, not a control. The hairline is the
        // same one the card uses for every inset surface, so the action reads
        // as a button without borrowing the segmented control's filled track.
        text: [
          "border px-2 font-medium text-xs [&_svg]:size-3.5",
          NODE_SHELL_CONTROL_HEIGHT_CLASS,
        ],
      },
    },
    compoundVariants: [
      {
        shape: "text",
        tone: ["default", "danger"],
        class: "border-glass-inset-border",
      },
      { shape: "text", tone: "inherit", class: "border-current/40" },
    ],
    defaultVariants: { tone: "default", shape: "icon" },
  }
);

export type NodeActionProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof nodeActionVariants>;

/**
 * Node button. `shape="icon"` (default) centers a 14px glyph in the shared 28px
 * shell-control square and requires an `aria-label`; `shape="inline"` is the
 * 18px square that fits a 20px line box; `shape="text"` keeps the shell height,
 * sizes its own width, and carries a visible label. All three share one muted
 * resting colour and hover fill, so a labelled action reads as a sibling of the
 * icons rather than as a segmented-control segment — never reach for the
 * app-wide `Button` inside a node card.
 * `tone="danger"` tints the hover red for destructive actions (e.g. delete node).
 * `tone="inherit"` is for an action inside a `Node.StatusPanel`: label, hairline
 * and hover take the panel's colour, so the action reads as a button on the tint.
 */
export const NodeAction = React.forwardRef<HTMLButtonElement, NodeActionProps>(
  ({ className, shape, tone, type, ...props }, ref) => (
    <button
      className={cn(nodeActionVariants({ shape, tone }), className)}
      data-slot="node-action"
      ref={ref}
      type={type ?? "button"}
      {...props}
    />
  )
);
NodeAction.displayName = "NodeAction";
