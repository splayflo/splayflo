/**
 * A version's time in the panel and the drawer (versions plan, settlement
 * 11): absolute, the date and the minute, in `locale` (the browser's when
 * absent). A person picks one moment out of 30 days; "3 days ago" would hide
 * which reconnect it was.
 */
export function formatVersionTime(createdAt: number, locale?: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(createdAt);
}
