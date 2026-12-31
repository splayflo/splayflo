import { persistentAtom } from "@nanostores/persistent";

/** Whether this browser mocks every generative request. */
export const $llmMock = persistentAtom<boolean>("llm-mock", false, {
  encode: (value) => (value ? "1" : "0"),
  decode: (value) => value === "1",
});

/** Imperative read for adapters, which have no hook to call. */
export function llmMockEnabled(): boolean {
  return $llmMock.get();
}
