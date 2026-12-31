const CLAUSES = [
  "The canvas received this response from the local mock provider",
  "No request left this machine and nothing was billed",
  "Bytes here are generated on the server, not by a model",
  "Wire framing, history, and viewers all behave as they do for a real run",
  "Switch the canvas toggle off to reach the active provider again",
  "This text exists so the viewer has more than a single line to render",
] satisfies readonly string[];

/** Deterministic per seed: same seed in, same string out, forever. */
export function mockSeededFiller(seed: number): string {
  let state = Math.abs(seed) + 1;
  const pool = [...CLAUSES];
  const picked: string[] = [];
  const wanted = 3;
  for (let i = 0; i < wanted && pool.length > 0; i += 1) {
    state = Math.sin(state * 12_989.8 + 78.233) * 43_758.5453;
    const random = state - Math.floor(state);
    const index = Math.floor(random * pool.length);
    picked.push(pool.splice(index, 1)[0] ?? CLAUSES[0] ?? "");
  }
  return `${picked.join(". ")}.`;
}
