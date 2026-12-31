import type { RefinerDraftAnswer } from "../PromptRefinerNode.types";

export function emptyDraftAnswer(): RefinerDraftAnswer {
  return { optionIds: [], otherSelected: false, text: "" };
}
