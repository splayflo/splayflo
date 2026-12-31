/**
 * Whether a generate node has something to run: user prompt text, a wired
 * user prompt, or inputs. A wire counts before it carries anything, as the
 * camera-path notice counts image wires: a cascade runs the generator behind
 * it first, and the runner refuses if the wire is still empty when it runs.
 * The context (system) prompt never counts, typed or wired: it directs the
 * model; it does not ask it anything.
 */
export function hasRunnableLlmContent(
  userPrompt: string,
  inputCount: number,
  userWired = false
): boolean {
  return userWired || userPrompt.trim().length > 0 || inputCount > 0;
}
