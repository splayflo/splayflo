import * as Y from "yjs";
import { sharedCanvasRevision } from "./sharedCanvasRevision";

function byKey([a]: [string, unknown], [b]: [string, unknown]): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The live value and CRDT identity, independent of map order or item splitting. */
export function sharedCanvasValueIdentity(value: unknown): unknown {
  if (!(value instanceof Y.AbstractType)) {
    return value;
  }
  const id = value._item?.id;
  const map = [...value._map]
    .sort(byKey)
    .map(([key, item]) => [key, item.id.client, item.id.clock, item.deleted]);
  const items: [number, number, number][] = [];
  for (let item = value._start; item !== null; item = item.right) {
    if (item.deleted) {
      continue;
    }
    const last = items.at(-1);
    if (
      last &&
      last[0] === item.id.client &&
      last[1] + last[2] === item.id.clock
    ) {
      last[2] += item.length;
    } else {
      items.push([item.id.client, item.id.clock, item.length]);
    }
  }
  const children =
    value instanceof Y.Map
      ? [...value]
          .sort(byKey)
          .map(([key, field]) => [key, sharedCanvasValueIdentity(field)])
      : value instanceof Y.XmlText
        ? value.toDelta()
        : value instanceof Y.XmlFragment
          ? value.toArray().map(sharedCanvasValueIdentity)
          : value.toJSON();
  return [
    id === undefined ? null : [id.client, id.clock],
    map,
    items,
    children,
  ];
}

export function sharedCanvasPromptRevision(value: unknown): string {
  return sharedCanvasRevision(["prompt", sharedCanvasValueIdentity(value)]);
}
