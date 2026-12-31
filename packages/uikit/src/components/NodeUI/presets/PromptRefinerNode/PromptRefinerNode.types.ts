import type * as React from "react";
import type { NodeState } from "../../Node";

export type RefinerQuestionKind = "radio" | "checkbox" | "text";

export type RefinerOption = {
  id: string;
  label: string;
  description?: string;
};

export type RefinerQuestion = {
  id: string;
  prompt: string;
  kind: RefinerQuestionKind;
  options?: RefinerOption[];
  allowOther?: boolean;
  placeholder?: string;
};

export type RefinerAnswer = {
  questionId: string;
  optionIds?: string[];
  text?: string;
};

export type RefinerRound = {
  id: string;
  questions: RefinerQuestion[];
  answers?: RefinerAnswer[];
};

export type RefinerPhase = "seed" | "refining" | "review" | "accepted";

export type RefinerSession = {
  seed: string;
  rounds: RefinerRound[];
  draft?: string;
  finalPrompt?: string;
  phase: RefinerPhase;
};

export type RefinerDraftAnswer = {
  optionIds: string[];
  otherSelected: boolean;
  text: string;
};

export type PromptRefinerNodeProps = {
  title: string;
  session: RefinerSession;
  state?: NodeState;
  errorMessage?: string;
  lifted?: boolean;
  headerActions?: React.ReactNode;
  className?: string;
  onSeedChange?: (seed: string) => void;
  onStart?: () => void;
  onSubmitRound?: (roundId: string, answers: RefinerAnswer[]) => void;
  onFinalPromptChange?: (prompt: string) => void;
  onAccept?: () => void;
  onRetry?: () => void;
};
