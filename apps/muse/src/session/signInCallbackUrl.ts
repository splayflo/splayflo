/**
 * Where Google sends the browser back to: the current path and query,
 * without the `error` and `error_description` Better Auth adds after a
 * failed attempt. A relative path passes Better Auth's origin check as is.
 */
export function signInCallbackUrl(href: string): string {
  const url = new URL(href);
  url.searchParams.delete("error");
  url.searchParams.delete("error_description");
  return `${url.pathname}${url.search}`;
}
