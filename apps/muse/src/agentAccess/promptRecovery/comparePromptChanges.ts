type Change = { start: number; end: number; text: string };

function diff(before: string, after: string): Change[] {
  let first = 0;
  let left = before.length;
  let right = after.length;
  while (first < left && first < right && before[first] === after[first]) {
    first += 1;
  }
  while (
    first < left &&
    first < right &&
    before[left - 1] === after[right - 1]
  ) {
    left -= 1;
    right -= 1;
  }
  const old = before.slice(first, left);
  const next = after.slice(first, right);
  if (old === "" || next === "" || old.length * next.length > 250_000) {
    return old === next ? [] : [{ start: first, end: left, text: next }];
  }
  const width = next.length + 1;
  const lengths = new Uint16Array((old.length + 1) * width);
  const at = (row: number, column: number) =>
    lengths[row * width + column] ?? 0;
  for (let row = old.length - 1; row >= 0; row -= 1) {
    for (let column = next.length - 1; column >= 0; column -= 1) {
      lengths[row * width + column] =
        old[row] === next[column]
          ? 1 + at(row + 1, column + 1)
          : Math.max(at(row + 1, column), at(row, column + 1));
    }
  }
  const changes: Change[] = [];
  let row = 0;
  let column = 0;
  let start = 0;
  let startNext = 0;
  const keep = () => {
    if (row > start || column > startNext) {
      changes.push({
        start: first + start,
        end: first + row,
        text: next.slice(startNext, column),
      });
    }
  };
  while (row < old.length && column < next.length) {
    if (old[row] === next[column]) {
      keep();
      start = ++row;
      startNext = ++column;
    } else if (at(row + 1, column) > at(row, column + 1)) {
      row += 1;
    } else {
      column += 1;
    }
  }
  row = old.length;
  column = next.length;
  keep();
  return changes;
}

function identical(a: Change, b: Change): boolean {
  return a.start === b.start && a.end === b.end && a.text === b.text;
}

function overlaps(a: Change, b: Change): boolean {
  if (a.start === b.start) {
    return true;
  }
  return a.start < b.start ? b.start < a.end : a.start < b.end;
}

/** Confirm the live merge preserved the independent change from both authors. */
export function comparePromptChanges(
  base: string,
  draft: string,
  agent: string,
  current: string
): "preserved" | "conflict" {
  if (base === draft || draft === current) {
    return "preserved";
  }
  const author = diff(base, draft);
  const external = diff(base, agent);
  if (
    author.some((a) => external.some((b) => !identical(a, b) && overlaps(a, b)))
  ) {
    return "conflict";
  }
  const currentChanges = diff(base, current);
  if (
    author.every((change) =>
      currentChanges.some((candidate) => identical(change, candidate))
    )
  ) {
    return "preserved";
  }
  const union = [
    ...external,
    ...author.filter((a) => !external.some((b) => identical(a, b))),
  ].sort((a, b) => b.start - a.start);
  const expected = union.reduce(
    (text, change) =>
      text.slice(0, change.start) + change.text + text.slice(change.end),
    base
  );
  return current === expected ? "preserved" : "conflict";
}
