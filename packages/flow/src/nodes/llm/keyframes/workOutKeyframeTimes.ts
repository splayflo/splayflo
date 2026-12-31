/**
 * The time of every picture among the keyframes, in wire order: a saved time
 * stays as it is; the others are worked out, never saved.
 *
 * With nothing set, the pictures sit evenly from 0 to 1. Otherwise each run of
 * unset pictures is spread evenly: a run before the first set time starts at
 * 0, a run after the last ends at 1, and a run between two set times sits
 * strictly between them, whatever order those times are in.
 */
export function workOutKeyframeTimes(
  saved: readonly (number | undefined)[]
): number[] {
  const count = saved.length;
  if (saved.every((time) => time === undefined)) {
    return saved.map((_, index) => (count === 1 ? 0 : index / (count - 1)));
  }
  const times: number[] = [];
  let index = 0;
  while (index < count) {
    const own = saved[index];
    if (own !== undefined) {
      times.push(own);
      index += 1;
      continue;
    }
    let end = index;
    while (end < count && saved[end] === undefined) {
      end += 1;
    }
    const run = end - index;
    const before = index > 0 ? saved[index - 1] : undefined;
    const after = end < count ? saved[end] : undefined;
    for (let step = 0; step < run; step += 1) {
      if (before === undefined && after !== undefined) {
        times.push((step * after) / run);
      } else if (before !== undefined && after === undefined) {
        times.push(before + ((1 - before) * (step + 1)) / run);
      } else if (before !== undefined && after !== undefined) {
        times.push(before + ((after - before) * (step + 1)) / (run + 1));
      }
    }
    index = end;
  }
  return times;
}
