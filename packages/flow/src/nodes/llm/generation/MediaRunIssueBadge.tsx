import {
  Badge,
  MOTION_PATTERNS,
  Node,
  Popover,
  PopoverContent,
  PopoverTrigger,
  useMotionReduced,
} from "@splayflo/uikit";
import { TriangleAlert } from "@splayflo/uikit/icons";
import { AnimatePresence, motion } from "motion/react";
import type { VideoObserverNotice } from "@/nodes/llm/useMediaJobBatch/useMediaJobBatch";

import type { GenerationStatusIssue } from "./generationStatusLabel";

export type IssueCopy = { label: string; detail: string; title?: string };
type Issue = IssueCopy & {
  id: string;
  actions: { label: string; onClick: () => void }[];
};

type OutputKind = "image" | "model";

function observerCopy(issue: VideoObserverNotice["issue"], output: OutputKind) {
  const name = output === "image" ? "Image" : "Model";
  const article = output === "image" ? "an" : "a";
  const copy = {
    artifact_missing: {
      label: `${name} missing`,
      detail: `The service finished the run, but Muse couldn’t retrieve ${article} ${output} file.`,
    },
    artifact_blocked: {
      label: "Save blocked",
      detail: `Muse couldn’t save the ${output}.`,
    },
    result_invalid: {
      label: `${name} unreadable`,
      detail: `Muse couldn’t open the ${output} file the service returned.`,
    },
    submission_unknown: {
      label: "Submission uncertain",
      detail: "Muse couldn’t confirm whether the service accepted the run.",
    },
    result_unknown: {
      label: "Result unconfirmed",
      detail: `Muse couldn’t confirm whether the run produced ${article} ${output}.`,
    },
    status_unavailable: {
      label: "Status unavailable",
      detail: "Muse couldn’t check the run’s status with the service.",
    },
    failed: {
      label: "Run failed",
      detail: "The service reported that it couldn’t complete the run.",
    },
    recipe_unreadable: {
      label: "Run unreadable",
      detail: "Muse couldn’t read the saved instructions for this run.",
    },
    fencing_missing: {
      label: "Run unconfirmed",
      detail: "Muse couldn’t verify which device owns this run.",
    },
    store_inconsistent: {
      label: "Run unconfirmed",
      detail: "Muse couldn’t verify the saved state of this run.",
    },
  } satisfies Record<VideoObserverNotice["issue"], IssueCopy>;
  return copy[issue];
}

function generationIssueCopy(
  issue: GenerationStatusIssue | undefined,
  output: OutputKind
): IssueCopy | null {
  switch (issue) {
    case "submission_uncertain":
      return {
        label: "Submission uncertain",
        detail:
          "Muse couldn’t confirm whether the server accepted the run. The original run may have executed.",
      };
    case "attention":
      return {
        label: "Run needs attention",
        detail: "Muse couldn’t confirm the outcome of the run.",
      };
    case "no_result":
      return {
        label: `No ${output}`,
        detail: `The run ended without ${output === "image" ? "an" : "a"} ${output}.`,
      };
    default:
      return null;
  }
}

export type MediaRunIssueBadgeProps = {
  generationIssue?: GenerationStatusIssue;
  nodeLabel: string;
  output: OutputKind;
  runError: IssueCopy | null;
  describeDiagnostic?: (diagnostic: unknown) => IssueCopy | null;
  actionError: string | null;
  observers: readonly VideoObserverNotice[];
  onObserverAction: (
    jobId: string,
    action: "retryResult" | "checkAgain" | "dismiss"
  ) => void;
  onAcknowledgeGeneration?: () => void;
};

const OBSERVER_ACTIONS = [
  { flag: "canRetryResult", action: "retryResult", label: "Retry result" },
  { flag: "canCheckAgain", action: "checkAgain", label: "Check again" },
  { flag: "canDismiss", action: "dismiss", label: "Dismiss" },
] satisfies readonly {
  flag: keyof VideoObserverNotice;
  action: Parameters<MediaRunIssueBadgeProps["onObserverAction"]>[1];
  label: string;
}[];

export function MediaRunIssueBadge({
  nodeLabel,
  output,
  describeDiagnostic,
  generationIssue,
  runError,
  actionError,
  observers,
  onObserverAction,
  onAcknowledgeGeneration,
}: MediaRunIssueBadgeProps) {
  const reduced = useMotionReduced();
  const summary =
    (generationIssue === "attention" && observers.length > 0) ||
    observers.some(
      ({ diagnostic }) => diagnostic && diagnostic === generationIssue
    )
      ? null
      : (describeDiagnostic?.(generationIssue) ??
        generationIssueCopy(generationIssue, output));
  const acknowledge =
    generationIssue === "submission_uncertain"
      ? onAcknowledgeGeneration
      : undefined;
  const issues: Issue[] = [
    ...(summary === null
      ? []
      : [
          {
            ...summary,
            id: "generation",
            detail: acknowledge
              ? `${summary.detail} Acknowledging lets you start a new run.`
              : summary.detail,
            actions: acknowledge
              ? [{ label: "Acknowledge uncertainty", onClick: acknowledge }]
              : [],
          },
        ]),
    ...observers.map((observer) => ({
      ...(describeDiagnostic?.(observer.diagnostic) ??
        observerCopy(observer.issue, output)),
      id: observer.jobId,
      actions: OBSERVER_ACTIONS.filter(({ flag }) => observer[flag]).map(
        ({ action, label }) => ({
          label,
          onClick: () => onObserverAction(observer.jobId, action),
        })
      ),
    })),
    ...(runError === null ? [] : [{ ...runError, id: "run", actions: [] }]),
    ...(actionError === null
      ? []
      : [
          {
            id: "action",
            label: "Action failed",
            detail: actionError,
            actions: [],
          },
        ]),
  ];
  const first = issues[0];
  const label =
    first && issues.length > 1
      ? `${first.label} +${issues.length - 1}`
      : first?.label;

  return (
    <>
      <output className="sr-only">{label}</output>
      <AnimatePresence initial={false}>
        {label === undefined ? null : (
          <motion.div
            className="flex"
            key="issue"
            {...MOTION_PATTERNS.popover}
            initial={reduced ? false : MOTION_PATTERNS.popover.initial}
          >
            <Popover>
              <PopoverTrigger asChild>
                <Badge
                  asChild
                  className="nodrag nopan min-h-6 cursor-pointer focus-visible:outline-2 focus-visible:outline-badge-warning-text focus-visible:outline-offset-2"
                  colorScheme="warning"
                >
                  <button type="button">
                    <TriangleAlert aria-hidden="true" />
                    {label}
                  </button>
                </Badge>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                aria-label={`${nodeLabel} issue details`}
                className="nodrag nopan nowheel max-h-(--radix-popover-content-available-height) max-w-[calc(100vw-1.5rem)] space-y-3 overflow-y-auto break-words border-badge-warning-border bg-badge-warning-bg p-3 text-badge-warning-text text-xs"
                collisionPadding={12}
                side="top"
                sideOffset={8}
              >
                {issues.map((issue) => (
                  <div className="space-y-1.5" key={issue.id}>
                    <p className="flex items-start gap-1.5 font-semibold">
                      <TriangleAlert
                        aria-hidden="true"
                        className="mt-0.5 size-3.5 shrink-0"
                      />
                      {issue.title ?? issue.label}
                    </p>
                    <p>{issue.detail}</p>
                    {issue.actions.length === 0 ? null : (
                      <div className="flex flex-wrap gap-1">
                        {issue.actions.map(
                          ({ label: actionLabel, onClick }) => (
                            <Node.Action
                              key={actionLabel}
                              onClick={onClick}
                              shape="text"
                              tone="inherit"
                            >
                              {actionLabel}
                            </Node.Action>
                          )
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </PopoverContent>
            </Popover>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
