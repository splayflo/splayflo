import { atom } from "nanostores";
/** Transient validation marks; persisted role intent remains on each edge. */
export const $flowInputRoutingErrors = atom<
  Readonly<Record<string, readonly string[]>>
>({});
