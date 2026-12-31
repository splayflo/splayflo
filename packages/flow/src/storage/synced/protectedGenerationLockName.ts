export function protectedGenerationLockName(personId: string): string {
  return `flow:generation:${encodeURIComponent(personId)}`;
}
