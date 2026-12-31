import * as React from "react";
import { X } from "@/icons";
import { cn } from "@/utils/cn";
import { Button } from "../../../Button";
import type {
  RefinerDraftAnswer,
  RefinerRound,
} from "./PromptRefinerNode.types";
import { RefinerReview } from "./RefinerReview";
import { RefinerRoundForm } from "./RefinerRoundForm";
import { RefinerRoundSummary } from "./RefinerRoundSummary";

interface RefinerOverlayProps {
  activeRound: RefinerRound | undefined;
  drafts: Record<string, RefinerDraftAnswer | undefined>;
  finalPrompt: string;
  phase: "seed" | "refining" | "review" | "accepted";
  submittedRounds: RefinerRound[];
  onClose: () => void;
  onDraftChange: (questionId: string, draft: RefinerDraftAnswer) => void;
  onFinalPromptChange?: (prompt: string) => void;
}

function roundAnswerCount(round: RefinerRound): number {
  return round.answers?.length ?? 0;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function RefinerOverlay({
  activeRound,
  drafts,
  finalPrompt,
  phase,
  submittedRounds,
  onClose,
  onDraftChange,
  onFinalPromptChange,
}: RefinerOverlayProps) {
  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center"
      role="dialog"
    >
      <button
        className="absolute inset-0 flex cursor-default bg-black/40 backdrop-blur-sm"
        onClick={onClose}
        tabIndex={-1}
        type="button"
      />
      <div
        className={cn(
          "relative flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border",
          "bg-background text-foreground shadow-xl"
        )}
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <span className="font-medium text-sm">Editing in fullscreen…</span>
          <Button
            aria-label="Close overlay"
            onClick={onClose}
            size="sm"
            variant="ghost"
          >
            <X className="size-4" />
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          {submittedRounds.map((round, index) => (
            <RefinerRoundSummary
              key={round.id}
              label={`Round ${index + 1}`}
              round={round}
              summary={plural(roundAnswerCount(round), "answer")}
            />
          ))}
          {activeRound && phase === "refining" ? (
            <>
              <h4 className="font-semibold text-sm">
                {`Round ${submittedRounds.length + 1} · ${plural(activeRound.questions.length, "question")}`}
              </h4>
              <RefinerRoundForm
                drafts={drafts}
                onDraftChange={onDraftChange}
                round={activeRound}
              />
            </>
          ) : null}
          {phase === "review" ? (
            <RefinerReview
              locked={false}
              onChange={onFinalPromptChange}
              prompt={finalPrompt}
            />
          ) : null}
          {phase === "accepted" ? (
            <RefinerReview locked prompt={finalPrompt} />
          ) : null}
        </div>
      </div>
    </div>
  );
}
