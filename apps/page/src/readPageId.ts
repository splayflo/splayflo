import { PAGE_ID_PATTERN } from "@splayflo/wire";

const PAGE_ID = new RegExp(PAGE_ID_PATTERN);

/** The page id in `/p/<id>` (one trailing slash allowed), or null. */
export function readPageId(pathname: string): string | null {
  const match = /^\/p\/([^/]+)\/?$/.exec(pathname);
  const id = match?.[1];
  return id !== undefined && PAGE_ID.test(id) ? id : null;
}
