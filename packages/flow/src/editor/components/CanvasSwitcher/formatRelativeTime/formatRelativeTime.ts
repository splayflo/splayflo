const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const formatter = new Intl.RelativeTimeFormat("en", { numeric: "always" });

export function formatRelativeTime(from: number, now: number): string {
  const elapsed = now - from;

  if (elapsed < MINUTE_MS) {
    return "now";
  }

  if (elapsed < HOUR_MS) {
    return formatter.format(-Math.floor(elapsed / MINUTE_MS), "minute");
  }

  if (elapsed < DAY_MS) {
    return formatter.format(-Math.floor(elapsed / HOUR_MS), "hour");
  }

  return formatter.format(-Math.floor(elapsed / DAY_MS), "day");
}
