export const API_BASE =
  import.meta.env.PUBLIC_API_BASE_URL ??
  import.meta.env.PUBLIC_SERVER_URL ??
  "http://localhost:3001";

/** Published pages use the editor's origin unless the build specifies another. */
export const PAGE_ORIGIN =
  import.meta.env.PUBLIC_PAGE_ORIGIN || window.location.origin;
