const TIME = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const DAY = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

/**
 * When a page went live, in the viewer's own time: "Published 14:05" today,
 * "Published Oct 28, 14:05" on any earlier day.
 */
export function formatPublishedAt(iso: string, now: Date): string {
  const published = new Date(iso);
  if (Number.isNaN(published.getTime())) {
    return "Published";
  }
  const time = TIME.format(published);
  const today =
    published.getFullYear() === now.getFullYear() &&
    published.getMonth() === now.getMonth() &&
    published.getDate() === now.getDate();
  return today
    ? `Published ${time}`
    : `Published ${DAY.format(published)}, ${time}`;
}
