/**
 * Puts the labeled run's sentences at the top of the one Context input:
 * the sentences, a blank line, then the person's Context.
 */
export function foldSentences(sentences: string, context: string): string {
  if (sentences === "") {
    return context;
  }
  return context.trim() === "" ? sentences : `${sentences}\n\n${context}`;
}
