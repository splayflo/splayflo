import { NO_PREAMBLE_INSTRUCTION } from "./constants";

/**
 * Appends the no-preamble instruction. Appending is deliberate: the user's
 * own system prompt leads, and this line reads as a refinement of it.
 */
export function appendNoPreamble(system: string): string {
  return system === ""
    ? NO_PREAMBLE_INSTRUCTION
    : `${system}\n\n${NO_PREAMBLE_INSTRUCTION}`;
}
