export function validateVideoSourceCount(sourceCount: number): string | null {
  return sourceCount > 1 ? "Only one source image is supported" : null;
}
