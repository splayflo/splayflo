import { cva, type VariantProps } from "cva";
import { motion } from "motion/react";
import * as React from "react";
import { Pencil } from "@/icons";
import { MOTION_EASE, MOTION_MS } from "@/motion";
import { cn } from "@/utils/cn";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../../Tooltip";
import {
  NODE_BODY_PAD_X_CLASS,
  NODE_FLAG_BORDER_CLASS,
  NODE_SECTION_GAP_CLASS,
  NODE_SECTION_PAD_Y_CLASS,
  NODE_SHELL_PAD_Y_CLASS,
  nodeActiveBorderClass,
  nodeStateBorderClass,
  nodeStateIcon,
  nodeStateLabel,
} from "./Node.tokens";
import type { NodeState } from "./Node.types";
import { NodeAction } from "./NodeAction";
import { NodeConnectionOverlay } from "./NodeConnectionOverlay";
import { NodeLayout } from "./NodeLayout";
import { NodeLayoutToggle } from "./NodeLayoutToggle";
import { NodeOutputRow } from "./NodeOutputRow";
import { NodeRow } from "./NodeRow";
import { NodeRunFooter } from "./NodeRunFooter";
import { NodeRunGauge } from "./NodeRunGauge";
import { useIsClipped } from "./useIsClipped/useIsClipped";
import { type UseLiftOptions, useLift } from "./useLift/useLift";

const NodeStateContext = React.createContext<NodeState>("idle");

/**
 * Marks a node that needs attention outside its own state — one whose empty
 * output blocked a run. It paints `NODE_FLAG_BORDER_CLASS` over the state
 * ring and leaves `state`, the status icon and the published state alone.
 */
export const NodeFlagContext = React.createContext(false);

export type NodeProps = Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
> & {
  state?: NodeState;
  /** Inline editors fit the containing layout and viewport, capped at 52rem. */
  size?: "default" | "editor";
  /** Paint the canvas-matched node surface without transparency or blur. */
  surface?: "glass" | "solid";
  /** When true (e.g. during drag) the card's drop shadow springs up, reading as lifted. */
  lifted?: boolean;
  /** Override the idle/lifted shadow endpoints and spring used by the lift animation. */
  liftOptions?: UseLiftOptions;
  /**
   * The card is active: its panel is open beside the canvas. Its edge ring
   * takes `nodeActiveBorderClass`; a flagged card's red still comes first.
   */
  active?: boolean;
};

/** The edge ring's border: the flag first, then active, then the state tint. */
function edgeBorderClass(
  flagged: boolean,
  active: boolean,
  state: NodeState
): string {
  if (flagged) {
    return NODE_FLAG_BORDER_CLASS;
  }
  return active ? nodeActiveBorderClass[state] : nodeStateBorderClass[state];
}

const NodeRoot = React.forwardRef<HTMLDivElement, NodeProps>(
  (
    {
      className,
      state = "idle",
      size = "default",
      surface = "glass",
      lifted = false,
      liftOptions,
      active = false,
      children,
      ...props
    },
    ref
  ) => {
    const boxShadow = useLift(lifted, liftOptions);
    const flagged = React.useContext(NodeFlagContext);
    return (
      <NodeStateContext.Provider value={state}>
        <motion.div
          className={cn(
            "group/node relative isolate rounded-node text-foreground [--node-body-pad-x-neg:-1rem] [--node-row-line:2.5rem]",
            size === "editor"
              ? "w-[min(52rem,max(18rem,calc(100vw-2.5rem)))] max-w-full"
              : "w-64",
            className
          )}
          data-active={active ? "" : undefined}
          data-flagged={flagged ? "" : undefined}
          data-slot="node"
          data-state={state}
          data-surface={surface}
          ref={ref}
          style={{ boxShadow }}
          {...props}
        >
          {/* The state ring sits behind the card and stays crisp at the edge. */}
          <div
            aria-hidden
            className={cn(
              "absolute -inset-px -z-20 rounded-[calc(var(--radius-node)+1px)] border-4",
              edgeBorderClass(flagged, active, state)
            )}
            data-slot="node-state-ring"
          />
          <div
            aria-hidden
            className={cn(
              "absolute inset-0 -z-10 rounded-node",
              surface === "solid"
                ? "bg-surface-overlay"
                : "bg-glass-bg/90 backdrop-blur-md"
            )}
            data-slot="node-surface"
          />
          {children}
        </motion.div>
      </NodeStateContext.Provider>
    );
  }
);
NodeRoot.displayName = "Node";

const NodeHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    className={cn(
      // `items-start`, not `items-center`: the title block is two lines tall and
      // the header controls belong on the first of them.
      "flex items-start gap-2 border-glass-inset-border border-b",
      NODE_SHELL_PAD_Y_CLASS,
      NODE_BODY_PAD_X_CLASS,
      className
    )}
    data-slot="node-header"
    ref={ref}
    {...props}
  />
));
NodeHeader.displayName = "NodeHeader";

/** Right-aligned cluster for header action buttons (maximize, close). */
const NodeHeaderActions = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    className={cn(
      // The cluster is the height of the title line and its 28px controls
      // overhang it evenly, so their glyphs land on the same centreline as the
      // name and the rename field.
      "ml-auto inline-flex h-5 items-center gap-0.5",
      className
    )}
    data-slot="node-header-actions"
    ref={ref}
    {...props}
  />
));
NodeHeaderActions.displayName = "NodeHeaderActions";

export type NodeNamingProps = {
  name?: string;
  kind?: string;
  draftName?: string;
  onDraftNameChange?: (draftName: string | undefined) => void;
  highlight?: boolean;
  isEditing?: boolean;
  onIsEditingChange?: (isEditing: boolean) => void;
  onCommit?: (name: string) => void;
  /** Rendered inside the name field while editing — e.g. the AI naming sparkle. */
  nameAction?: React.ReactNode;
};

/**
 * The header's first line. The name, the rename field and the header action
 * buttons all sit in a box of this height, so their glyphs share one centreline
 * whether or not the node carries a second line.
 */
const NODE_TITLE_LINE_CLASS = "h-5";

/** Keys hint shown under the field, in the box the kind occupies at rest. */
const NAME_EDIT_HINT = "Enter saves · Esc cancels";

type NodeTitleProps = React.HTMLAttributes<HTMLDivElement> &
  NodeNamingProps & {
    /**
     * Shown on the caption line at rest in place of the kind — for a titled
     * thing that has no kind, such as a canvas row's node count. Editing still
     * swaps it for the keys hint.
     */
    caption?: React.ReactNode;
    /** Accessible name of the pencil. */
    renameLabel?: string;
    /** Accessible name of the rename field. */
    fieldLabel?: string;
  };

const NodeTitle = React.forwardRef<HTMLDivElement, NodeTitleProps>(
  (
    {
      className,
      children,
      name,
      kind,
      draftName,
      onDraftNameChange,
      highlight = false,
      isEditing = false,
      onIsEditingChange,
      onCommit,
      nameAction,
      caption,
      renameLabel = "Rename node",
      fieldLabel = "Node name",
      ...props
    },
    ref
  ) => {
    const nameRef = React.useRef<HTMLHeadingElement>(null);
    const isClipped = useIsClipped(nameRef);
    const trimmed = (name ?? "").trim();
    const display = children ?? (trimmed === "" ? kind : trimmed);
    const showKind = children === undefined && trimmed !== "";
    const editable = onCommit !== undefined;
    // Editing always opens on the title the card is showing: a node with no
    // name of its own is displaying its kind, so that is what gets edited.
    // An empty field with the kind as a placeholder would make the user retype
    // what they can already read.
    const seed = draftName ?? (trimmed === "" ? (kind ?? "") : trimmed);
    const [draft, setDraft] = React.useState(seed);
    const skipBlur = React.useRef(false);
    React.useEffect(() => {
      setDraft(seed);
    }, [seed]);

    const commit = (next: string) => {
      const value = next.trim();
      // Naming a node exactly its kind is the same as leaving it unnamed — the
      // header reads identically either way — so it is stored as no name.
      const nextName = value === (kind ?? "").trim() ? "" : value;
      onDraftNameChange?.(undefined);
      onCommit?.(nextName);
      onIsEditingChange?.(false);
    };

    const cancel = () => {
      onDraftNameChange?.(undefined);
      setDraft(seed);
      onIsEditingChange?.(false);
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter") {
        event.preventDefault();
        skipBlur.current = true;
        commit(event.currentTarget.value);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        skipBlur.current = true;
        cancel();
      }
    };

    // Leaving the field keeps the edit, same as Enter; only Escape discards.
    const handleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
      if (skipBlur.current) {
        skipBlur.current = false;
        return;
      }
      commit(event.currentTarget.value);
    };

    const field = (
      <span
        className={cn(
          // `nodrag` so a press in the field edits text instead of moving the node.
          "nodrag -mx-1.5 box-border flex min-w-0 flex-1 items-center gap-0.5 rounded-field border border-ring/80 bg-glass-inset-bg pr-0.5 pl-1 ring-2 ring-ring/20",
          NODE_TITLE_LINE_CLASS
        )}
      >
        <input
          aria-label={fieldLabel}
          // The field only exists once editing has been asked for, so focus is
          // what the user just requested rather than a hijack.
          autoFocus
          className="min-w-0 flex-1 border-0 bg-transparent p-0 font-semibold text-sm leading-none tracking-[-0.01em] outline-none"
          onBlur={handleBlur}
          onChange={(event) => setDraft(event.target.value)}
          onFocus={(event) => {
            // Each editing session starts with its own blur guard: the flag set
            // by the previous Enter must not swallow this session's blur.
            skipBlur.current = false;
            event.currentTarget.select();
          }}
          onKeyDown={handleKeyDown}
          value={draft}
        />
        {nameAction}
      </span>
    );

    const heading = (
      <motion.h3
        animate={
          highlight
            ? {
                backgroundColor: [
                  "transparent",
                  "color-mix(in oklab, var(--accent, currentColor) 25%, transparent)",
                  "transparent",
                ],
                // One `flash` to the tint and one back.
                transition: {
                  duration: (2 * MOTION_MS.flash) / 1000,
                  times: [0, 0.5, 1],
                  ease: MOTION_EASE.move,
                },
              }
            : undefined
        }
        className={cn(
          // Sized to the name, not to the line: the dashed rule ends with the
          // text and the pencil sits right after it. The row still caps it, so a
          // long name truncates instead of pushing the pencil out.
          "min-w-0 truncate font-semibold text-sm leading-5 tracking-[-0.01em]",
          // A permanent dashed rule marks the name as editable; it darkens with
          // the pencil on hover. The card is a drag surface, so the gesture is a
          // double-click — the pencil is the single-click way in.
          editable
            ? "border-glass-inset-border border-b border-dashed transition-colors group-hover/node:border-muted-foreground"
            : undefined
        )}
        data-name-arrived={highlight ? "true" : undefined}
        onDoubleClick={editable ? () => onIsEditingChange?.(true) : undefined}
        onMouseDown={(event) => {
          if (event.detail > 1) {
            event.preventDefault();
          }
        }}
        ref={nameRef}
      >
        {display}
      </motion.h3>
    );

    const titledHeading =
      isClipped && typeof display === "string" ? (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>{heading}</TooltipTrigger>
            <TooltipContent>{display}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : (
        heading
      );

    return (
      <div className={cn("min-w-0 flex-1", className)} ref={ref} {...props}>
        <div
          className={cn("flex items-center gap-1", NODE_TITLE_LINE_CLASS)}
          data-slot="node-title-line"
        >
          {isEditing ? field : titledHeading}
          {/* The slot is held whether or not the pencil shows, so the title
              keeps its width and the ellipsis never moves on hover. */}
          {isEditing || !editable ? null : (
            <NodeAction
              aria-label={renameLabel}
              className="nodrag opacity-0 transition-opacity focus-visible:opacity-100 group-hover/node:opacity-100"
              onClick={() => onIsEditingChange?.(true)}
              shape="inline"
            >
              <Pencil aria-hidden />
            </NodeAction>
          )}
        </div>
        {(kind === undefined && caption === undefined) ||
        children !== undefined ? null : (
          // Always rendered, even when it has nothing to say: the header must
          // not change height as a node gains a name or enters editing.
          <p
            className="mt-0.5 h-3.5 truncate text-meta text-muted-foreground leading-none"
            data-testid="node-title-kind"
          >
            {isEditing ? NAME_EDIT_HINT : (caption ?? (showKind ? kind : null))}
          </p>
        )}
      </div>
    );
  }
);
NodeTitle.displayName = "NodeTitle";

const NodeDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    className={cn("mt-0.5 text-meta text-muted-foreground", className)}
    ref={ref}
    {...props}
  />
));
NodeDescription.displayName = "NodeDescription";

/** Per-state color for the icon tint, keyed off Badge colorScheme tokens. */
const nodeStateIconColor: Record<NodeState, string> = {
  idle: "text-badge-neutral-text",
  ready: "text-badge-cyan-text",
  running: "text-badge-info-text",
  complete: "text-background",
  error: "text-badge-danger-text",
  dirty: "text-badge-warning-text",
};

/** Status indicator: a state icon with a spinner while running; the word shows on hover/focus. */
function NodeStatus({
  label,
  hint,
}: {
  label?: string;
  hint?: React.ReactNode;
}) {
  const state = React.useContext(NodeStateContext);
  const Icon = nodeStateIcon[state];
  const word = label ?? nodeStateLabel[state];
  const isRunning = state === "running";
  // `complete` is the terminal success marker: render the check on a solid disc
  // (high ink mass) so it never reads like the hollow `ready` dot when zoomed out.
  const isComplete = state === "complete";

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            aria-label={word}
            className={cn(
              "mt-px inline-flex shrink-0 cursor-help",
              isComplete
                ? "size-3.5 items-center justify-center rounded-full bg-node-complete-fill text-background"
                : nodeStateIconColor[state]
            )}
            role="img"
          >
            <Icon
              className={isRunning ? "motion-safe:animate-spin" : undefined}
              size={isComplete ? 10 : 14}
            />
          </span>
        </TooltipTrigger>
        <TooltipContent>
          <span className="font-medium">{word}</span>
          {hint ? (
            <span className="mt-0.5 block text-muted-foreground">{hint}</span>
          ) : null}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

const NodeSection = React.forwardRef<
  HTMLElement,
  React.HTMLAttributes<HTMLElement>
>(({ className, ...props }, ref) => (
  <section
    className={cn(
      "flex flex-col",
      NODE_SECTION_GAP_CLASS,
      NODE_SECTION_PAD_Y_CLASS,
      NODE_BODY_PAD_X_CLASS,
      className
    )}
    data-slot="node-section"
    ref={ref}
    {...props}
  />
));
NodeSection.displayName = "NodeSection";

const NodeSectionTitle = React.forwardRef<
  HTMLHeadingElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h4
    className={cn("text-muted-foreground text-section uppercase", className)}
    ref={ref}
    {...props}
  />
));
NodeSectionTitle.displayName = "NodeSectionTitle";

const NodeFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    className={cn(
      "flex items-center justify-end gap-2 border-glass-inset-border border-t",
      NODE_SHELL_PAD_Y_CLASS,
      NODE_BODY_PAD_X_CLASS,
      className
    )}
    data-slot="node-footer"
    ref={ref}
    {...props}
  />
));
NodeFooter.displayName = "NodeFooter";

const nodeStatusPanelVariants = cva(
  [
    "rounded-[0.75rem] border px-3 py-2 text-xs leading-relaxed",
    "transition-colors",
  ],
  {
    variants: {
      tone: {
        default: "border-glass-inset-border bg-glass-inset-bg text-foreground",
        muted:
          "border-glass-inset-border bg-glass-inset-bg text-muted-foreground",
        success:
          "border-badge-success-border bg-badge-success-bg text-badge-success-text",
        warning:
          "border-badge-warning-border bg-badge-warning-bg text-badge-warning-text",
        danger:
          "border-badge-danger-border bg-badge-danger-bg text-badge-danger-text",
      },
    },
    defaultVariants: { tone: "default" },
  }
);

const NodeStatusPanel = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> &
    VariantProps<typeof nodeStatusPanelVariants>
>(({ className, tone, ...props }, ref) => (
  <div
    className={cn(nodeStatusPanelVariants({ tone }), className)}
    data-slot="node-status-panel"
    ref={ref}
    {...props}
  />
));
NodeStatusPanel.displayName = "NodeStatusPanel";

const NodeHelp = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    className={cn("text-meta text-muted-foreground leading-relaxed", className)}
    data-slot="node-help"
    ref={ref}
    {...props}
  />
));
NodeHelp.displayName = "NodeHelp";

export const Node = Object.assign(NodeRoot, {
  Header: NodeHeader,
  HeaderActions: NodeHeaderActions,
  Action: NodeAction,
  Layout: NodeLayout,
  LayoutToggle: NodeLayoutToggle,
  Title: NodeTitle,
  Description: NodeDescription,
  Status: NodeStatus,
  Section: NodeSection,
  SectionTitle: NodeSectionTitle,
  Footer: NodeFooter,
  RunFooter: NodeRunFooter,
  RunGauge: NodeRunGauge,
  StatusPanel: NodeStatusPanel,
  Help: NodeHelp,
  ConnectionOverlay: NodeConnectionOverlay,
  Row: NodeRow,
  OutputRow: NodeOutputRow,
});
