import { PAGE_ID_PATTERN } from "@splayflo/wire";

const PAGE_ID = new RegExp(PAGE_ID_PATTERN);

/** A page id as the node mints it: 22 base64url characters, no padding. */
export function isPageId(value: string): boolean {
  return PAGE_ID.test(value);
}
