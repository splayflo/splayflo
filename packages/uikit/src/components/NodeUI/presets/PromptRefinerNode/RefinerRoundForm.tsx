import type {
  RefinerDraftAnswer,
  RefinerRound,
} from "./PromptRefinerNode.types";
import { RefinerQuestionField } from "./RefinerQuestionField";
import { emptyDraftAnswer } from "./utils/emptyDraftAnswer";

export type RefinerRoundFormProps = {
  round: RefinerRound;
  drafts: Record<string, RefinerDraftAnswer | undefined>;
  onDraftChange: (questionId: string, draft: RefinerDraftAnswer) => void;
  disabled?: boolean;
};

export function RefinerRoundForm({
  round,
  drafts,
  onDraftChange,
  disabled,
}: RefinerRoundFormProps) {
  return (
    <div className="flex flex-col gap-3" data-slot="refiner-round-form">
      {round.questions.map((question) => (
        <RefinerQuestionField
          disabled={disabled}
          draft={drafts[question.id] ?? emptyDraftAnswer()}
          key={question.id}
          onChange={(draft) => onDraftChange(question.id, draft)}
          question={question}
        />
      ))}
    </div>
  );
}
