import { type PageResponse, PUBLIC_PAGES_PATH } from "@splayflo/wire";
import { isPageResponse } from "./isPageResponse";

export type PageAnswer =
  | { kind: "page"; page: PageResponse }
  | { kind: "missing" }
  | { kind: "failed" };

/**
 * Asks the open page route for `id`. A 404 is a page that is not there; any
 * other status, a body that is not a page, or no answer at all failed.
 */
export async function fetchPage(
  id: string,
  fetchFn: (input: string) => Promise<Response> = fetch
): Promise<PageAnswer> {
  try {
    const response = await fetchFn(`${PUBLIC_PAGES_PATH}${id}`);
    if (response.status === 404) {
      return { kind: "missing" };
    }
    if (!response.ok) {
      return { kind: "failed" };
    }
    const body: unknown = await response.json();
    return isPageResponse(body)
      ? { kind: "page", page: body }
      : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}
