/** Indices that mount a real renderer: what is in view, widened by one side. */
export function slideWindow(
  inView: readonly number[],
  total: number
): number[] {
  if (total === 0) {
    return [];
  }
  if (inView.length === 0) {
    return [0];
  }
  const first = Math.max(0, Math.min(...inView) - 1);
  const last = Math.min(total - 1, Math.max(...inView) + 1);
  const window: number[] = [];
  for (let index = first; index <= last; index += 1) {
    window.push(index);
  }
  return window;
}
