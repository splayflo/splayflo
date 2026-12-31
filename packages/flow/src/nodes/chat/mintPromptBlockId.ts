import { PROMPT_BLOCK_ID_LENGTH, PROMPT_BLOCK_ID_PREFIX } from "./constants";

const BASE = 36;
const UINT32_RANGE = 2 ** 32;

function randomFraction(): number {
  const [value] = crypto.getRandomValues(new Uint32Array(1));
  return (value ?? 0) / UINT32_RANGE;
}

/** `p-` plus four base-36 characters. `random` returns a number in [0, 1). */
export function mintPromptBlockId(
  random: () => number = randomFraction
): string {
  let id = PROMPT_BLOCK_ID_PREFIX;
  for (let i = 0; i < PROMPT_BLOCK_ID_LENGTH; i += 1) {
    id += Math.floor(random() * BASE).toString(BASE);
  }
  return id;
}
