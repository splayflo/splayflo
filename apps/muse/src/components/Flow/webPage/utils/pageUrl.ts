/** Build a published page URL on the configured origin. */
export function pageUrl(pageId: string, origin: string): string {
  return `${origin}/p/${pageId}`;
}
