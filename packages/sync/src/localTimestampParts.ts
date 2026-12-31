const pad = (value: number): string => String(value).padStart(2, "0");

/** `YYYY-MM-DD` and `HH-MM-SS` of a moment, in local time. */
export function localTimestampParts(at: Date): { date: string; time: string } {
  return {
    date: [
      String(at.getFullYear()),
      pad(at.getMonth() + 1),
      pad(at.getDate()),
    ].join("-"),
    time: [pad(at.getHours()), pad(at.getMinutes()), pad(at.getSeconds())].join(
      "-"
    ),
  };
}
