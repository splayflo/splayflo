/** A run whose fields and files would not fit under its operation's request cap. */
export function requestBodyTooLargeError(maxBytes: number): string {
  const megabytes = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
  return `This run is too large to send: its inputs add up to more than ${megabytes} MB`;
}
