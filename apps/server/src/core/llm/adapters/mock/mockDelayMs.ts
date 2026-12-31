const DEFAULT_DELAY_MS = 40;

/**
 * Read inline from `process.env` on every call, like every other server env in
 * this codebase — there is no config module, and reading at call time keeps
 * tests able to set it without re-importing.
 */
export function mockDelayMs(): number {
  const parsed = Number.parseInt(process.env.LLM_MOCK_DELAY_MS ?? "", 10);
  if (!Number.isInteger(parsed) || parsed < 0) {
    return DEFAULT_DELAY_MS;
  }
  return parsed;
}
