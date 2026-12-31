import type {
  RefinerDraftAnswer,
  RefinerQuestion,
} from "../PromptRefinerNode.types";

export function isDraftAnswerComplete(
  question: RefinerQuestion,
  draft: RefinerDraftAnswer | undefined
): boolean {
  if (question.kind === "text") {
    return draft !== undefined && draft.text.trim().length > 0;
  }
  if (!draft) {
    return question.kind === "checkbox";
  }
  if (draft.otherSelected) {
    return draft.text.trim().length > 0;
  }
  if (question.kind === "radio") {
    return draft.optionIds.length === 1;
  }
  return true;
}
