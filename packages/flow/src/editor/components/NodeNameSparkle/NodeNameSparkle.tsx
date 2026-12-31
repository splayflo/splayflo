import { useStore } from "@nanostores/react";
import {
  MOTION_PATTERNS,
  Node,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  useMotionReduced,
} from "@splayflo/uikit";
import { LoaderCircle, RefreshCw, Sparkles } from "@splayflo/uikit/icons";
import { AnimatePresence, motion } from "motion/react";
import { canOfferSamples } from "@/nodes/llm/canOfferSamples";
import { $flowNameAdapter } from "@/stores/flowNameAdapter";
import { $modelCatalog, refreshModelCatalog } from "@/stores/modelCatalog";

export type NodeNameSparkleProps = {
  nodeId: string;
  input?: "image" | "text";
  /** Whether the node kind can be named from its content at all. */
  hasSource: boolean;
  /** Whether that content currently holds anything to name from. */
  canName: boolean;
  disabledReason?: string;
  isPending: boolean;
  onRequest: () => void;
};

/**
 * Starts an AI name request from inside the rename field. The request itself
 * lives in `useNodeName`, on the node: this button unmounts as soon as the
 * editor closes, and a name already in flight has to outlive that.
 */
export function NodeNameSparkle({
  nodeId,
  hasSource,
  canName,
  disabledReason: blocked,
  input = "text",
  isPending,
  onRequest,
}: NodeNameSparkleProps) {
  const reduced = useMotionReduced();
  const adapter = useStore($flowNameAdapter);
  const { access, isLoading } = useStore($modelCatalog);
  if (!hasSource) {
    return null;
  }

  const issue = adapter?.route?.(input).reason;
  const disabledReason =
    blocked ?? (issue ? `${issue} Type a name instead.` : undefined);
  const disabled = disabledReason !== undefined || !canName || isPending;
  const tooltip =
    disabledReason ??
    (isPending
      ? "Naming…"
      : canName
        ? "Name with AI"
        : "Nothing to name from yet");

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex" title={disabledReason}>
            <Node.Action
              aria-description={disabledReason}
              aria-label="Name with AI"
              data-node-id={nodeId}
              disabled={disabled}
              onClick={onRequest}
              // Keeping focus in the field: a blur would commit and close the
              // editor before the generated name could land in it.
              onMouseDown={(event) => event.preventDefault()}
              shape="inline"
              title={disabledReason}
            >
              {isPending ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : (
                <Sparkles aria-hidden />
              )}
            </Node.Action>
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-72">{tooltip}</TooltipContent>
      </Tooltip>
      {adapter?.route && !blocked ? (
        <span className="inline-flex w-4.5 shrink-0">
          <AnimatePresence initial={false}>
            {issue && !isLoading && !canOfferSamples(access, "text") ? (
              <motion.span
                className="inline-flex"
                key="refresh"
                {...(reduced ? { initial: false } : MOTION_PATTERNS.popover)}
              >
                <Node.Action
                  aria-description={disabledReason}
                  aria-label="Refresh models"
                  onClick={refreshModelCatalog}
                  onMouseDown={(event) => event.preventDefault()}
                  shape="inline"
                  title="Refresh models"
                >
                  <RefreshCw aria-hidden />
                </Node.Action>
              </motion.span>
            ) : null}
          </AnimatePresence>
        </span>
      ) : null}
    </TooltipProvider>
  );
}
