/** The queue key of one person's file: their entries share the prefix `<personId>|`. */
export function uploadQueueKey(personId: string, hash: string): string {
  return `${personId}|${hash}`;
}
