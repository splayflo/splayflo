import * as React from "react";
import { Maximize2 } from "@/icons";
import { cn } from "@/utils/cn";
import { Button } from "../../../Button";
import { Node } from "../../Node";
import { NODE_BODY_PAD_X_CLASS } from "../../Node/Node.tokens";
import type {
  PromptRefinerNodeProps,
  RefinerDraftAnswer,
  RefinerRound,
} from "./PromptRefinerNode.types";
import { RefinerDraftStrip } from "./RefinerDraftStrip";
import { RefinerOverlay } from "./RefinerOverlay";
import { RefinerReview } from "./RefinerReview";
import { RefinerRoundForm } from "./RefinerRoundForm";
import { RefinerRoundSummary } from "./RefinerRoundSummary";
import { RefinerSeedForm } from "./RefinerSeedForm";
import { isDraftAnswerComplete } from "./utils/isDraftAnswerComplete";
import { toRefinerAnswers } from "./utils/toRefinerAnswers";

type DraftsByRound = Record<
  string,
  Record<string, RefinerDraftAnswer | undefined> | undefined
>;

function roundAnswerCount(round: RefinerRound): number {
  return round.answers?.length ?? 0;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function PromptRefinerNode({
  title,
  session,
  state = "idle",
  errorMessage,
  lifted = false,
  headerActions,
  className,
  onSeedChange,
  onStart,
  onSubmitRound,
  onFinalPromptChange,
  onAccept,
  onRetry,
}: PromptRefinerNodeProps) {
  const [expanded, setExpanded] = React.useState(false);
  const [draftsByRound, setDraftsByRound] = React.useState<DraftsByRound>({});

  const isRunning = state === "running";
  const isError = state === "error";
  const submittedRounds = session.rounds.filter(
    (round) => round.answers !== undefined
  );
  const activeRound = session.rounds.find(
    (round) => round.answers === undefined
  );
  const activeDrafts = (activeRound && draftsByRound[activeRound.id]) ?? {};
  const unanswered = activeRound
    ? activeRound.questions.filter(
        (question) =>
          !isDraftAnswerComplete(question, activeDrafts[question.id])
      ).length
    : 0;

  const handleDraftChange = React.useCallback(
    (roundId: string, questionId: string, draft: RefinerDraftAnswer) => {
      setDraftsByRound((previous) => ({
        ...previous,
        [roundId]: { ...previous[roundId], [questionId]: draft },
      }));
    },
    []
  );

  const handleSubmit = () => {
    if (!activeRound) {
      return;
    }
    onSubmitRound?.(
      activeRound.id,
      toRefinerAnswers(activeRound.questions, activeDrafts)
    );
  };

  let body: React.ReactNode = null;
  if (session.phase === "seed") {
    body = (
      <RefinerSeedForm
        disabled={isRunning}
        onSeedChange={(seed) => onSeedChange?.(seed)}
        seed={session.seed}
      />
    );
  } else if (session.phase === "refining") {
    body = (
      <>
        {submittedRounds.map((round, index) => (
          <RefinerRoundSummary
            key={round.id}
            label={`Round ${index + 1}`}
            round={round}
            summary={plural(roundAnswerCount(round), "answer")}
          />
        ))}
        {activeRound ? (
          <>
            <Node.SectionTitle>
              {`Round ${submittedRounds.length + 1} · ${plural(activeRound.questions.length, "question")}`}
            </Node.SectionTitle>
            <RefinerRoundForm
              disabled={isRunning}
              drafts={activeDrafts}
              onDraftChange={(questionId, draft) =>
                handleDraftChange(activeRound.id, questionId, draft)
              }
              round={activeRound}
            />
          </>
        ) : null}
        {session.draft ? <RefinerDraftStrip draft={session.draft} /> : null}
      </>
    );
  } else if (session.phase === "review") {
    body = (
      <>
        {submittedRounds.map((round, index) => (
          <RefinerRoundSummary
            key={round.id}
            label={`Round ${index + 1}`}
            round={round}
            summary={plural(roundAnswerCount(round), "answer")}
          />
        ))}
        <RefinerReview
          locked={false}
          onChange={onFinalPromptChange}
          prompt={session.finalPrompt ?? ""}
        />
      </>
    );
  } else {
    const totalAnswers = submittedRounds.reduce(
      (sum, round) => sum + roundAnswerCount(round),
      0
    );
    body = (
      <>
        <RefinerRoundSummary
          label={plural(submittedRounds.length, "round")}
          summary={plural(totalAnswers, "answer")}
        />
        <RefinerReview locked prompt={session.finalPrompt ?? ""} />
      </>
    );
  }

  let footer: React.ReactNode;
  if (isError) {
    footer = (
      <Button onClick={onRetry} size="sm" variant="outline">
        Retry
      </Button>
    );
  } else if (session.phase === "seed") {
    footer = (
      <>
        <span className="mr-auto text-muted-foreground text-xs">
          or wire a seed in
        </span>
        <Button
          disabled={session.seed.trim().length === 0 || isRunning}
          onClick={onStart}
          size="sm"
        >
          Start refining
        </Button>
      </>
    );
  } else if (session.phase === "refining") {
    footer = (
      <>
        {unanswered > 0 ? (
          <span className="mr-auto text-muted-foreground text-xs">
            {`${unanswered} unanswered`}
          </span>
        ) : null}
        <Button
          disabled={unanswered > 0 || isRunning || !activeRound}
          onClick={handleSubmit}
          size="sm"
        >
          Submit answers
        </Button>
      </>
    );
  } else if (session.phase === "review") {
    footer = (
      <Button
        className="bg-node-complete-fill text-background hover:bg-node-complete-fill/85"
        disabled={isRunning}
        onClick={onAccept}
        size="sm"
      >
        Accept prompt
      </Button>
    );
  } else {
    footer = (
      <span className="mr-auto text-muted-foreground text-xs">Locked</span>
    );
  }

  return (
    <Node
      className={cn("flex h-full max-h-160 min-h-40 w-72 flex-col", className)}
      lifted={lifted}
      state={state}
    >
      <Node.Header>
        <Node.Status />
        <Node.Title>{title}</Node.Title>
        <Node.HeaderActions>
          <Node.Action
            aria-label="Expand refiner"
            onClick={() => setExpanded(!expanded)}
          >
            <Maximize2 />
          </Node.Action>
          {headerActions}
        </Node.HeaderActions>
      </Node.Header>
      <div
        className={cn(
          "nowheel flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto py-2.5",
          NODE_BODY_PAD_X_CLASS
        )}
        data-slot="refiner-content-region"
      >
        {body}
        {isError && errorMessage ? (
          <Node.StatusPanel tone="danger">{errorMessage}</Node.StatusPanel>
        ) : null}
      </div>
      <Node.Footer>{footer}</Node.Footer>
      {expanded ? (
        <RefinerOverlay
          activeRound={activeRound}
          drafts={activeDrafts}
          finalPrompt={session.finalPrompt ?? ""}
          onClose={() => setExpanded(false)}
          onDraftChange={(questionId, draft) =>
            handleDraftChange(activeRound?.id ?? "", questionId, draft)
          }
          onFinalPromptChange={onFinalPromptChange}
          phase={session.phase}
          submittedRounds={submittedRounds}
        />
      ) : null}
    </Node>
  );
}
