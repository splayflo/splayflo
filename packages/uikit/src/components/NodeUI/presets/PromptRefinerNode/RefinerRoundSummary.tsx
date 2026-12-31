import * as React from "react";
import { Check, ChevronRight } from "@/icons";
import { cn } from "@/utils/cn";
import type { RefinerRound } from "./PromptRefinerNode.types";
import { formatAnswer } from "./utils/formatAnswer";

export type RefinerRoundSummaryProps = {
  label: string;
  summary: string;
  round?: RefinerRound;
};

function SummaryRow({ label, summary }: { label: string; summary: string }) {
  return (
    <>
      <Check className="size-3 shrink-0 text-badge-success-text" />
      <span className="font-medium text-foreground">{label}</span>
      <span className="text-muted-foreground">{summary}</span>
    </>
  );
}

export function RefinerRoundSummary({
  label,
  summary,
  round,
}: RefinerRoundSummaryProps) {
  const [expanded, setExpanded] = React.useState(false);
  const rowClass =
    "flex w-full items-center gap-2 rounded-[0.5rem] border border-glass-inset-border bg-glass-inset-bg px-2.5 py-1.5 text-xs";

  if (!round?.answers) {
    return (
      <div className={rowClass} data-slot="refiner-round-summary">
        <SummaryRow label={label} summary={summary} />
      </div>
    );
  }

  const answers = round.answers;

  return (
    <div className="flex flex-col gap-1.5" data-slot="refiner-round-summary">
      <button
        className={cn(rowClass, "nodrag cursor-pointer text-left")}
        onClick={() => setExpanded((open) => !open)}
        type="button"
      >
        <SummaryRow label={label} summary={summary} />
        <ChevronRight
          className={cn(
            "ml-auto size-3 shrink-0 text-muted-foreground transition-transform",
            expanded && "rotate-90"
          )}
        />
      </button>
      {expanded ? (
        <dl className="flex flex-col gap-1 px-2.5 text-meta">
          {round.questions.map((question) => {
            const answer = answers.find(
              (candidate) => candidate.questionId === question.id
            );
            return (
              <div className="flex flex-col" key={question.id}>
                <dt className="text-muted-foreground">{question.prompt}</dt>
                <dd className="text-foreground">
                  {answer ? formatAnswer(question, answer) : "—"}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : null}
    </div>
  );
}
