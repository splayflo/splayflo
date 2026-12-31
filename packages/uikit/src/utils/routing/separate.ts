/**
 * Least-squares positions under separation constraints: `x[j] - x[i] >= gap`
 * for every `i` in `before[j]`, every `i < j`. This is the "satisfy" pass of
 * VPSC (Dwyer, Marriott & Stuckey, 2006) with unit weights: members are taken
 * in order, each joins the block of its most violated constraint, and a block
 * sits at the mean of its members' wishes. Members with no constraints keep
 * their own position.
 */
export function separate(
  desired: number[],
  before: number[][],
  gap: number
): number[] {
  const offset = desired.map(() => 0);
  const blockOf = desired.map(() => -1);
  const blocks: { vars: number[]; posn: number }[] = [];
  const pos = (v: number): number => blocks[blockOf[v]].posn + offset[v];

  for (let v = 0; v < desired.length; v++) {
    let b = blocks.length;
    blocks.push({ vars: [v], posn: desired[v] });
    blockOf[v] = b;

    for (;;) {
      let worst = 1e-9;
      let wu = -1;
      let wv = -1;

      for (const w of blocks[b].vars) {
        for (const u of before[w]) {
          if (blockOf[u] === b) {
            continue;
          }

          const violation = pos(u) + gap - pos(w);

          if (violation > worst) {
            worst = violation;
            wu = u;
            wv = w;
          }
        }
      }

      if (wu < 0) {
        break;
      }

      const a = blockOf[wu];
      const shift = offset[wu] + gap - offset[wv];

      for (const x of blocks[b].vars) {
        offset[x] += shift;
        blockOf[x] = a;
        blocks[a].vars.push(x);
      }

      blocks[b].vars = [];
      let sum = 0;

      for (const x of blocks[a].vars) {
        sum += desired[x] - offset[x];
      }

      blocks[a].posn = sum / blocks[a].vars.length;
      b = a;
    }
  }

  return desired.map((_, v) => pos(v));
}
