/** Media-only results are meaningful even when their text is empty. */
export function hasMeaningfulGenerationOutput(output: {
  text: string;
  media?: unknown;
}): boolean {
  return output.media !== undefined || output.text.trim().length > 0;
}
