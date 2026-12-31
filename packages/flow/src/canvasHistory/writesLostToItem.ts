import * as Y from "yjs";

type StackItem = Y.UndoManager["undoStack"][number];
type DeleteSet = StackItem["insertions"];

/** Every struct `set` names in `doc`'s store; a range may begin inside one. */
function structsIn(doc: Y.Doc, set: DeleteSet): Y.Item[] {
  const structs: Y.Item[] = [];
  for (const [client, ranges] of set.clients) {
    for (const { clock, len } of ranges) {
      let at = clock;
      while (at < clock + len) {
        const struct = Y.getItem(doc.store, Y.createID(client, at));
        if (struct instanceof Y.Item) {
          structs.push(struct);
        }
        at = struct.id.clock + struct.length;
      }
    }
  }
  return structs;
}

/**
 * The value `write` replaced, from the item's own record: the first item on
 * its origins (the key's value each write found when it was made) that the
 * item did not write itself.
 */
function replacedBy(write: Y.Item, item: StackItem, doc: Y.Doc): Y.Item | null {
  let origin = write.origin;
  while (origin !== null) {
    const left = Y.getItem(doc.store, origin);
    if (!(left instanceof Y.Item)) {
      return null;
    }
    if (!Y.isDeleted(item.insertions, left.id)) {
      return left;
    }
    origin = left.origin;
  }
  return null;
}

/**
 * The writes that lost a concurrent merge to `item`'s own, which would stop
 * Yjs's undo (or redo) of `item` from giving back what it replaced.
 * When two devices set one key at once, every copy keeps the write of
 * the higher client id and the other lies deleted between it and the value
 * both replaced. Yjs gives a replaced value back only past writes the item
 * itself made, so undoing the winning step deletes its write, finds the lost
 * write in the way, and leaves the key empty.
 *
 * For every key of a map under `roots` (an element's fields, its data keys,
 * a prompt element's attributes) whose value now is the item's own write,
 * this answers each item between that write and the value it replaced that
 * the item did not write: the replaced value is the first one on the write's
 * origins the item did not write, and only when the item's own deletions
 * hold it (it was the key's value when the step wrote). A key whose value is
 * another device's later write, or that another device removed, is not
 * looked at: the item's write no longer holds it (3.2's skip rule). With one
 * writer nothing lies between, so the answer is null.
 */
export function writesLostToItem(
  item: StackItem,
  doc: Y.Doc,
  roots: readonly Y.Map<unknown>[]
): DeleteSet | null {
  const lost = Y.createDeleteSet();
  for (const write of structsIn(doc, item.insertions)) {
    if (
      write.parentSub === null ||
      write.deleted ||
      !roots.some((root) => Y.isParentOf(root, write))
    ) {
      continue;
    }
    const replaced = replacedBy(write, item, doc);
    if (replaced === null || !Y.isDeleted(item.deletions, replaced.id)) {
      continue;
    }
    // A live write is the last item of its key, so this walk ends at it.
    for (let at = replaced.right; at !== null; at = at.right) {
      if (!Y.isDeleted(item.insertions, at.id)) {
        const ranges = lost.clients.get(at.id.client) ?? [];
        ranges.push({ clock: at.id.clock, len: at.length });
        lost.clients.set(at.id.client, ranges);
      }
    }
  }
  return lost.clients.size === 0 ? null : lost;
}
