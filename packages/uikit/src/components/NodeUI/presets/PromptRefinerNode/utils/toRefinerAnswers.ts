import type {
  RefinerAnswer,
  RefinerDraftAnswer,
  RefinerQuestion,
} from "../PromptRefinerNode.types";

export function toRefinerAnswers(
  questions: RefinerQuestion[],
  drafts: Record<string, RefinerDraftAnswer | undefined>
): RefinerAnswer[] {
  return questions.map((question) => {
    const draft = drafts[question.id];
    const answer: RefinerAnswer = { questionId: question.id };
    if (question.kind !== "text" && draft && draft.optionIds.length > 0) {
      answer.optionIds = [...draft.optionIds];
    }
    const text = draft ? draft.text.trim() : "";
    const wantsText = question.kind === "text" || draft?.otherSelected === true;
    if (wantsText && text.length > 0) {
      answer.text = text;
    }
    return answer;
  });
}
