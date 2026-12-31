export const SEED_MAX = 2 ** 31 - 1;

export function randomSeed(): number {
  return Math.floor(Math.random() * (SEED_MAX + 1));
}
