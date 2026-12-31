type Box = { id: string; x: number; y: number; width: number; height: number };

/**
 * Members in reading order: rows top to bottom, each row left to right. An
 * item joins the current row when its top is strictly above the bottom of the
 * row's first item. No constant: an import grid's cells all have one size and
 * no card grows past its cell, so the rule gives the dropped file order.
 */
export function orderByReadingOrder<T extends Box>(items: readonly T[]): T[] {
  const byTop = [...items].sort(
    (a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id)
  );
  const rows: T[][] = [];
  for (const item of byTop) {
    const row = rows.at(-1);
    const first = row?.[0];
    if (row && first && item.y < first.y + first.height) {
      row.push(item);
    } else {
      rows.push([item]);
    }
  }
  return rows.flatMap((row) =>
    row.sort((a, b) => a.x - b.x || a.y - b.y || a.id.localeCompare(b.id))
  );
}
