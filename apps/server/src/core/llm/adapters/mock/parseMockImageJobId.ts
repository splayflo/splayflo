/** Only non-PNG Replace jobs need the format marker. Old IDs keep their original layout. */
const MOCK_IMAGE_JOB_ID =
  /^[0-9a-f-]{36}\.(?:replace:(jpeg|webp)\.)?(\d+)\.(-?\d*)\.(.*)$/;

export type MockImageJob = {
  readyAt: number;
  format?: "jpeg" | "webp";
  seed?: number;
  aspectRatio?: string;
};

/**
 * Reads back everything the mock image host needs from its own upstream id,
 * so a job survives a server restart with nothing kept in memory.
 */
export function parseMockImageJobId(id: string): MockImageJob | undefined {
  const match = MOCK_IMAGE_JOB_ID.exec(id);
  if (match === null) {
    return undefined;
  }
  const [, format, readyAt = "", seed = "", aspectRatio = ""] = match;
  return {
    readyAt: Number(readyAt),
    ...(format === "jpeg" || format === "webp" ? { format } : {}),
    ...(seed === "" ? {} : { seed: Number(seed) }),
    ...(aspectRatio === "" ? {} : { aspectRatio }),
  };
}
