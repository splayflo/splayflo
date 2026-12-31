import type {
  RefinerAnswer,
  RefinerQuestion,
} from "../PromptRefinerNode.types";

export function formatAnswer(
  question: RefinerQuestion,
  answer: RefinerAnswer
): string {
  const labels = (answer.optionIds ?? []).map(
    (id) => question.options?.find((option) => option.id === id)?.label ?? id
  );
  const parts = answer.text ? [...labels, answer.text] : labels;
  return parts.length > 0 ? parts.join(", ") : "—";
}
