export function ordinalProgress(index: number, length: number): number {
  if (length <= 1) {
    return 1;
  }
  return (length - 1 - index) / (length - 1);
}
