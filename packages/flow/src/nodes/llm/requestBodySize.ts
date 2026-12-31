/** The bytes a submit's JSON fields (UTF-8) and its files take, before multipart framing. */
export function requestBodySize(
  fields: unknown,
  fileSizes: readonly number[]
): number {
  const fieldBytes = new TextEncoder().encode(
    JSON.stringify(fields)
  ).byteLength;
  return fieldBytes + fileSizes.reduce((sum, size) => sum + size, 0);
}
